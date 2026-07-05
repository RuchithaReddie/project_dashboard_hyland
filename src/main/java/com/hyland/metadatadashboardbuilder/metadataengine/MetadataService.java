package com.hyland.metadatadashboardbuilder.metadataengine;

/**
 * Contract for persisting discovered schema metadata for a dataset.
 */
public interface MetadataService {

    /**
     * Persists discovered field metadata for the supplied dataset.
     *
     * @param datasetId the identifier of the dataset being enriched
     * @param schemaDiscoveryResult the discovered schema metadata
     * @return a summary describing the persisted metadata
     */
    MetadataSummary persistMetadata(Long datasetId, com.hyland.metadatadashboardbuilder.schema.SchemaDiscoveryResult schemaDiscoveryResult);
}
