package com.hyland.metadatadashboardbuilder.dataset;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

import java.util.List;

/**
 * Contract for dataset lifecycle management operations.
 */
public interface DatasetService {

    /**
     * Creates and persists a new dataset.
     *
     * @param name the dataset display name
     * @param originalFileName the original uploaded file name
     * @param uploadedBy the uploader identifier
     * @param schemaHash the computed schema hash
     * @param status the initial status
     * @return the persisted dataset summary
     */
    DatasetSummaryDTO createDataset(String name, String originalFileName, String uploadedBy, String schemaHash, String status);

    /**
     * Updates dataset information.
     *
     * @param datasetId the dataset identifier
     * @param name the new dataset name
     * @param status the new status
     * @return the updated dataset summary
     */
    DatasetSummaryDTO updateDataset(Long datasetId, String name, String status);

    /**
     * Deletes a dataset by marking it as deleted.
     *
     * @param datasetId the dataset identifier
     */
    void deleteDataset(Long datasetId);

    /**
     * Archives a dataset.
     *
     * @param datasetId the dataset identifier
     */
    void archiveDataset(Long datasetId);

    /**
     * Restores an archived dataset.
     *
     * @param datasetId the dataset identifier
     */
    void restoreDataset(Long datasetId);

    /**
     * Retrieves the details of a dataset.
     *
     * @param datasetId the dataset identifier
     * @return the details payload
     */
    DatasetDetailsDTO getDatasetDetails(Long datasetId);

    /**
     * Lists datasets with pagination and sorting support.
     *
     * @param pageable pagination and sort configuration
     * @return a paged list of dataset summaries
     */
    Page<DatasetSummaryDTO> listDatasets(Pageable pageable);

    /**
     * Searches datasets by name or file name.
     *
     * @param keyword the search keyword
     * @param pageable pagination and sort configuration
     * @return a paged list of matching dataset summaries
     */
    Page<DatasetSummaryDTO> searchDatasets(String keyword, Pageable pageable);

    /**
     * Calculates statistics for a dataset.
     *
     * @param datasetId the dataset identifier
     * @return statistics payload
     */
    DatasetStatisticsDTO calculateStatistics(Long datasetId);
}
