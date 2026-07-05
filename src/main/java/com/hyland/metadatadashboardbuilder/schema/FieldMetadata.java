package com.hyland.metadatadashboardbuilder.schema;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Metadata describing one discovered field within a JSON structure.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FieldMetadata {

    private String fieldName;
    private String fieldPath;
    private String dataType;
    private boolean isArray;
    private boolean isObject;
    private String parentPath;
    private boolean nullable;
    private int depthLevel;
}
