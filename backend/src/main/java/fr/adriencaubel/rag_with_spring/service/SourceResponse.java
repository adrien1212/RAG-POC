package fr.adriencaubel.rag_with_spring.service;

import java.util.UUID;

public record SourceResponse(UUID documentId, String filename, String excerpt, Double score) {}

