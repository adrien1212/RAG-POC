package fr.adriencaubel.rag_with_spring.service;

import fr.adriencaubel.rag_with_spring.model.SourceDocument;
import fr.adriencaubel.rag_with_spring.repository.DocumentRepository;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.ai.document.Document;
import org.springframework.stereotype.Service;
import org.springframework.ai.chat.messages.Message;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class RetrievalService {

    private final ChatClient chatClient;

    private final ChatMemory chatMemory;

    private final DocumentRepository documentRepository;

    public RetrievalService(ChatClient chatClient, ChatMemory chatMemory, DocumentRepository documentRepository) {
        this.chatClient = chatClient;
        this.chatMemory = chatMemory;
        this.documentRepository = documentRepository;
    }

    public ChatClientResponse ask(UUID conversationId, String question) {
        return chatClient.prompt()
                .user(question)
                // Only link between the HTTP request and the stored history
                .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, conversationId.toString()))
                .call()
                .chatClientResponse();
    }

    public List<Message> get(UUID conversationId) {
        return chatMemory.get(conversationId.toString());
    }

    public List<SourceResponse> toOfficialSources(List<Document> docs) {
        Set<UUID> ids = docs.stream()
                .map(d -> UUID.fromString(String.valueOf(d.getMetadata().get("document_id"))))
                .collect(Collectors.toSet());

        // get fileName for each ids
        Map<UUID, String> filenames = documentRepository.findAllById(ids).stream()
                .collect(Collectors.toMap(SourceDocument::getId, SourceDocument::getFilename));

        // c. One SourceResponse per chunk
        return docs.stream()
                .map(d -> {
                    UUID id = UUID.fromString(String.valueOf(d.getMetadata().get("document_id")));
                    String text = d.getText();
                    String excerpt = text.length() > 200 ? text.substring(0, 200) + "…" : text;
                    return new SourceResponse(id, filenames.getOrDefault(id, "unknown"), excerpt, d.getScore());
                })
                .toList();
    }
}
