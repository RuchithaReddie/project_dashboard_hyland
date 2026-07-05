package com.hyland.metadatadashboardbuilder.service;

import com.hyland.metadatadashboardbuilder.dto.response.UploadDatasetResponse;
import org.springframework.web.multipart.MultipartFile;

/**
 * Service contract for dataset upload operations.
 */
public interface UploadService {

    /**
     * Stores an uploaded JSON dataset and returns a response payload.
     *
     * @param file the uploaded JSON file
     * @param uploadedBy the user or system identifier responsible for the upload
     * @return a response containing the persisted dataset details
     */
    UploadDatasetResponse uploadDataset(MultipartFile file, String uploadedBy);
}
