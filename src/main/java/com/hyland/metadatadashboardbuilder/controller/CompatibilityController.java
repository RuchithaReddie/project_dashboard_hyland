package com.hyland.metadatadashboardbuilder.controller;

import com.hyland.metadatadashboardbuilder.compatibility.CompatibilityRequestDTO;
import com.hyland.metadatadashboardbuilder.compatibility.CompatibilityResponseDTO;
import com.hyland.metadatadashboardbuilder.compatibility.CompatibilityService;
import com.hyland.metadatadashboardbuilder.dto.common.ApiResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDateTime;

@RestController
@RequestMapping("/api/compatibility")
@RequiredArgsConstructor
public class CompatibilityController {

    private final CompatibilityService compatibilityService;

    @PostMapping
    public ResponseEntity<ApiResponse<CompatibilityResponseDTO>> evaluateCompatibility(@RequestBody CompatibilityRequestDTO request) {
        try {
            return ResponseEntity.ok(ApiResponse.<CompatibilityResponseDTO>builder()
                    .success(true)
                    .message("Compatibility evaluated successfully")
                    .data(compatibilityService.evaluateCompatibility(request))
                    .timestamp(LocalDateTime.now())
                    .build());
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(ApiResponse.<CompatibilityResponseDTO>builder()
                    .success(false)
                    .message(ex.getMessage())
                    .data(null)
                    .timestamp(LocalDateTime.now())
                    .build());
        }
    }
}