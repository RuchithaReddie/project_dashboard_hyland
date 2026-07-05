package com.hyland.metadatadashboardbuilder.querybuilder;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;

/**
 * Result of validating a query request before logical query construction.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class QueryValidationResult {

    private boolean valid;
    private List<String> validationMessages;
    private List<String> warnings;
}
