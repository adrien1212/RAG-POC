package fr.adriencaubel.rag_with_spring.controller;

import fr.adriencaubel.rag_with_spring.model.SourceDocument;
import fr.adriencaubel.rag_with_spring.service.StorageService;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PagedModel;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.UUID;

@RestController
@RequestMapping("/files")
public class DocumentController {

    private final StorageService storageService;

    public DocumentController(StorageService storageService) {
        this.storageService = storageService;
    }

    @GetMapping
    public ResponseEntity<PagedModel<SourceDocument>> get(Pageable pageable) {
        return ResponseEntity.ok(new PagedModel<>(storageService.findAll(pageable)));
    }

    @PostMapping
    public ResponseEntity<Void> handleFileUpload(@RequestParam("file") MultipartFile file) {
        storageService.storeAndEmbed(file);
        return ResponseEntity.ok().build();
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteFile(@PathVariable UUID id) {
        storageService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
