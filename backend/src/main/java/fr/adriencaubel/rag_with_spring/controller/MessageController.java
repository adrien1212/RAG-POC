package fr.adriencaubel.rag_with_spring.controller;

import fr.adriencaubel.rag_with_spring.model.Conversation;
import fr.adriencaubel.rag_with_spring.repository.ConversationRepository;
import fr.adriencaubel.rag_with_spring.service.RetrievalService;
import org.springframework.ai.chat.client.ChatClientResponse;
import org.springframework.ai.chat.messages.MessageType;
import org.springframework.ai.document.Document;
import org.springframework.ai.rag.advisor.RetrievalAugmentationAdvisor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/conversations/{conversationId}/messages")
public class MessageController {

    public record ChatRequest(String question) {}

    /** role is "user" or "assistant". */
    public record MessageResponse(String role, String text) {}

    private static final int TITLE_MAX_LENGTH = 60;

    private final RetrievalService retrievalService;
    private final ConversationRepository conversationRepository;

    public MessageController(RetrievalService retrievalService, ConversationRepository conversationRepository) {
        this.retrievalService = retrievalService;
        this.conversationRepository = conversationRepository;
    }

    @GetMapping
    public ResponseEntity<List<MessageResponse>> getMessages(@PathVariable UUID conversationId) {
        findConversation(conversationId);
        List<MessageResponse> messages = retrievalService.get(conversationId).stream()
                .filter(m -> m.getMessageType() == MessageType.USER || m.getMessageType() == MessageType.ASSISTANT)
                .map(m -> new MessageResponse(m.getMessageType().name().toLowerCase(), m.getText()))
                .toList();
        return ResponseEntity.ok(messages);
    }

    @PostMapping
    public ResponseEntity<AnwserDto> ask(@PathVariable UUID conversationId, @RequestBody ChatRequest request) {
        if (request.question() == null || request.question().isBlank()) {
            return null;
        }
        Conversation conversation = findConversation(conversationId);
        // The first question becomes the title, so conversations can be told apart in the list
        if (ConversationController.DEFAULT_TITLE.equals(conversation.getTitle())) {
            String question = request.question().strip();
            conversation.rename(question.length() > TITLE_MAX_LENGTH
                    ? question.substring(0, TITLE_MAX_LENGTH - 1) + "…"
                    : question);
            conversationRepository.save(conversation);
        }

        ChatClientResponse chatClientResponse = retrievalService.ask(conversationId, request.question());

        List<Document> docs = (List<Document>) chatClientResponse.context()
                .getOrDefault(RetrievalAugmentationAdvisor.DOCUMENT_CONTEXT, List.of());
        return ResponseEntity.ok(new AnwserDto(chatClientResponse.chatResponse().getResult().getOutput().getText(), retrievalService.toOfficialSources(docs)));
    }

    private Conversation findConversation(UUID conversationId) {
        return conversationRepository.findById(conversationId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Conversation " + conversationId + " not found"));
    }
}
