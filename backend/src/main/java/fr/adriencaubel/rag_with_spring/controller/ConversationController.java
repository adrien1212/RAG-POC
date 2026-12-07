package fr.adriencaubel.rag_with_spring.controller;

import fr.adriencaubel.rag_with_spring.model.Conversation;
import fr.adriencaubel.rag_with_spring.repository.ConversationRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PagedModel;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.time.OffsetDateTime;
import java.util.UUID;

@RestController
@RequestMapping("/conversations")
public class ConversationController {

    public record ConversationResponse(UUID id, String title, OffsetDateTime createdAt) {
        static ConversationResponse from(Conversation conversation) {
            return new ConversationResponse(conversation.getId(), conversation.getTitle(), conversation.getCreatedAt());
        }
    }

    public static final String DEFAULT_TITLE = "New conversation";

    private final ConversationRepository conversationRepository;

    public ConversationController(ConversationRepository conversationRepository) {
        this.conversationRepository = conversationRepository;
    }

    @GetMapping
    public ResponseEntity<PagedModel<ConversationResponse>> getConversations(Pageable pageable) {
        return ResponseEntity.ok(new PagedModel<>(
                conversationRepository.findAll(pageable).map(ConversationResponse::from)));
    }

    @PostMapping
    public ResponseEntity<ConversationResponse> create() {
        // No authentication yet: each conversation gets a random owner identifier
        Conversation conversation = conversationRepository.save(
                new Conversation(UUID.randomUUID().toString(), DEFAULT_TITLE));
        return ResponseEntity
                .created(URI.create("/conversations/" + conversation.getId()))
                .body(ConversationResponse.from(conversation));
    }
}
