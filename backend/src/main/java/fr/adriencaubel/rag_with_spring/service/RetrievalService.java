package fr.adriencaubel.rag_with_spring.service;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.memory.ChatMemory;
import org.springframework.stereotype.Service;
import org.springframework.ai.chat.messages.Message;

import java.util.List;
import java.util.UUID;

@Service
public class RetrievalService {

    private final ChatClient chatClient;

    private final ChatMemory chatMemory;

    public RetrievalService(ChatClient chatClient, ChatMemory chatMemory) {
        this.chatClient = chatClient;
        this.chatMemory = chatMemory;
    }

    public String ask(UUID conversationId, String question) {
        return chatClient.prompt()
                .user(question)
                // Only link between the HTTP request and the stored history
                .advisors(a -> a.param(ChatMemory.CONVERSATION_ID, conversationId.toString()))
                .call()
                .content();
    }

    public List<Message> get(UUID conversationId) {
        return chatMemory.get(conversationId.toString());
    }
}
