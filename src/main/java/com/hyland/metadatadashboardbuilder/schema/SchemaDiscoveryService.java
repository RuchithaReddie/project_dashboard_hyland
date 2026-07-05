package com.hyland.metadatadashboardbuilder.schema;

/**
 * Contract for discovering schema metadata from raw JSON content.
 */
public interface SchemaDiscoveryService {

    /**
     * Discovers schema metadata recursively from the supplied JSON content.
     *
     * @param jsonContent raw JSON payload as a string
     * @return a structured discovery result containing the inferred schema metadata
     */
    SchemaDiscoveryResult discover(String jsonContent);
}
