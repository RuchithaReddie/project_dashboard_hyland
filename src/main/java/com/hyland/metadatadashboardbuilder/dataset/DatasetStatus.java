package com.hyland.metadatadashboardbuilder.dataset;

/**
 * Lifecycle states for a managed dataset.
 */
public enum DatasetStatus {
    UPLOADED,
    PROCESSING,
    PROCESSED,
    ARCHIVED,
    DELETED,
    FAILED
}
