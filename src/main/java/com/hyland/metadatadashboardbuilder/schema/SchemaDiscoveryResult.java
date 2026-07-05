package com.hyland.metadatadashboardbuilder.schema;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * Result object returned by the schema discovery engine.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SchemaDiscoveryResult {

    private String datasetName;
    private String rootCollection;
    private List<FieldMetadata> fieldMetadata;
}
