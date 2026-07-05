package com.hyland.metadatadashboardbuilder.querybuilder;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Represents a field selected for a logical query.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LogicalField {

    private String roleName;
    private String fieldPath;
    private String fieldName;
    private String dataType;
}
