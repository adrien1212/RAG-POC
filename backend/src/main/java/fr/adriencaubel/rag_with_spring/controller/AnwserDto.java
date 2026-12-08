package fr.adriencaubel.rag_with_spring.controller;

import fr.adriencaubel.rag_with_spring.service.SourceResponse;
import org.springframework.ai.document.Document;

import java.util.List;

public record AnwserDto(String text, List<SourceResponse> sources) {
}
