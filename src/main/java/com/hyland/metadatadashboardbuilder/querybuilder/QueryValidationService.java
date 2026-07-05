package com.hyland.metadatadashboardbuilder.querybuilder;

import com.hyland.metadatadashboardbuilder.dto.request.QueryRequest;

/**
 * Service contract for validating query requests.
 */
public interface QueryValidationService {

    /**
     * Validates a query request and returns a structured validation result.
     *
     * @param queryRequest the request to validate
     * @return the validation outcome
     */
    QueryValidationResult validate(QueryRequest queryRequest);
}
