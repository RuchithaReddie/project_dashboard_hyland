package com.hyland.metadatadashboardbuilder.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * Response payload describing a discovered dataset field and its metadata.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class DatasetFieldResponse {

    private Long id;
    private String fieldName;
    private String fieldPath;
    private String dataType;
    private String role;
    private String aggregation;
    private Boolean isArray;
    private Boolean isObject;
    private Boolean isNullable;
}
