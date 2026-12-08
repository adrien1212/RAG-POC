package fr.adriencaubel.rag_with_spring;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.advisor.vectorstore.QuestionAnswerAdvisor;
import org.springframework.ai.chat.client.advisor.MessageChatMemoryAdvisor;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.chat.memory.ChatMemoryRepository;
import org.springframework.ai.chat.memory.MessageWindowChatMemory;
import org.springframework.ai.chat.prompt.PromptTemplate;
import org.springframework.ai.document.Document;
import org.springframework.ai.rag.advisor.RetrievalAugmentationAdvisor;
import org.springframework.ai.rag.generation.augmentation.ContextualQueryAugmenter;
import org.springframework.ai.rag.preretrieval.query.transformation.CompressionQueryTransformer;
import org.springframework.ai.rag.preretrieval.query.transformation.RewriteQueryTransformer;
import org.springframework.ai.rag.retrieval.search.DocumentRetriever;
import org.springframework.ai.rag.retrieval.search.VectorStoreDocumentRetriever;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

import java.util.List;


@SpringBootApplication
public class RagWithSpringApplication {

	private static Logger log = LoggerFactory.getLogger(RagWithSpringApplication.class);

	public static void main(String[] args) {
		SpringApplication.run(RagWithSpringApplication.class, args);
	}

	@Bean
	ChatMemory chatMemory(ChatMemoryRepository chatMemoryRepository) {
		return MessageWindowChatMemory.builder()
				.chatMemoryRepository(chatMemoryRepository)   // JdbcChatMemoryRepository (Postgres), auto-configured
				.maxMessages(10)
				.build();
	}

	@Bean
	ChatClient defaultChatClient(ChatClient.Builder builder, VectorStore vectorStore, ChatMemory chatMemory) {
		ChatClient.Builder rewriteBuilder = builder.clone();

		// 1. The real retriever: vector search in pgvector
		DocumentRetriever vectorRetriever = VectorStoreDocumentRetriever.builder()
				.vectorStore(vectorStore)
				.topK(5)
				.similarityThreshold(0.5)
				.build();

		// 2. Wrapper: delegates to the real one, then logs what came back
		DocumentRetriever loggingRetriever = query -> {
			List<Document> docs = vectorRetriever.retrieve(query);
			log.info("Rewritten query: {} -> {} chunk(s)", query.text(), docs.size());
			docs.forEach(d -> log.info("  score={} {}", d.getScore(),
					d.getText().substring(0, Math.min(80, d.getText().length())).replace('\n', ' ')));
			return docs;
		};

		return builder
				.defaultAdvisors(
						MessageChatMemoryAdvisor.builder(chatMemory).build(),   // 1st: load history, save the raw question
						RetrievalAugmentationAdvisor
								.builder()
								.queryTransformers(CompressionQueryTransformer.builder()
										.chatClientBuilder(rewriteBuilder)
										.build())
								.documentRetriever(loggingRetriever)
								.queryAugmenter(ContextualQueryAugmenter.builder()
										.promptTemplate(new PromptTemplate("""
											Contexte:
											---------------------
											{context}
											---------------------
			
											Question: {query}
			
											Tu réponds UNIQUEMENT à partir du contexte fourni.
											Si le contexte ne contient pas la réponse, dis-le explicitement.
											Réponds en français.""")
										).emptyContextPromptTemplate(
												new PromptTemplate("Je ne trouve pas la réponse dans les documents.")
										).build())
								.build()
				).build();
	}
}
