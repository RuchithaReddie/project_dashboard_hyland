package com.hyland.metadatadashboardbuilder.compatibility;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Represents a field that is compatible with a given chart role.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class CompatibleFieldDTO {

    private String fieldName;
    private String fieldPath;
    private String dataType;
    private String role;
    private String aggregation;
    private boolean isArray;
    private boolean isObject;
    private String parentPath;
}
