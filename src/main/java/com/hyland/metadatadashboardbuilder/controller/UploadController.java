package com.hyland.metadatadashboardbuilder.controller;

import com.hyland.metadatadashboardbuilder.dto.common.ApiResponse;
import com.hyland.metadatadashboardbuilder.dto.response.UploadDatasetResponse;
import com.hyland.metadatadashboardbuilder.exception.DuplicateDatasetException;
import com.hyland.metadatadashboardbuilder.exception.InvalidFileException;
import com.hyland.metadatadashboardbuilder.exception.InvalidJsonException;
import com.hyland.metadatadashboardbuilder.service.UploadService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;

/**
 * REST controller for dataset upload operations.
 */
@RestController
@RequestMapping("/api/upload")
@RequiredArgsConstructor
@Slf4j
public class UploadController {

    private final UploadService uploadService;

    /**
     * Accepts a JSON file upload and persists its metadata for later processing.
     *
     * @param file the uploaded JSON file
     * @param uploadedBy the user or system identifier that initiated the upload
     * @return a standardized API response containing the uploaded dataset details
     */
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<ApiResponse<UploadDatasetResponse>> uploadDataset(
            @RequestParam(value = "file", required = false) MultipartFile file,
            @RequestParam(value = "uploadedBy", required = false) String uploadedBy) {

        try {
            UploadDatasetResponse response = uploadService.uploadDataset(file, uploadedBy);

            ApiResponse<UploadDatasetResponse> apiResponse = ApiResponse.<UploadDatasetResponse>builder()
                    .success(true)
                    .message("Dataset uploaded successfully")
                    .data(response)
                    .timestamp(LocalDateTime.now())
                    .build();

            return ResponseEntity.ok(apiResponse);
        } catch (InvalidFileException | InvalidJsonException ex) {
            log.error("Dataset upload validation failed.", ex);
            return ResponseEntity.badRequest().body(errorResponse(ex.getMessage()));
        } catch (DuplicateDatasetException ex) {
            log.error("Dataset upload rejected because the dataset already exists.", ex);
            return ResponseEntity.status(409).body(errorResponse(ex.getMessage()));
        } catch (Exception ex) {
            log.error("Dataset upload failed unexpectedly.", ex);
            return ResponseEntity.internalServerError().body(errorResponse("Dataset upload failed. Please check the server logs for details."));
        }
    }

    private ApiResponse<UploadDatasetResponse> errorResponse(String message) {
        return ApiResponse.<UploadDatasetResponse>builder()
                .success(false)
                .message(message)
                .data(null)
                .timestamp(LocalDateTime.now())
                .build();
    }
}
