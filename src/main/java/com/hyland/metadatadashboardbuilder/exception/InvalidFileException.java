package com.hyland.metadatadashboardbuilder.exception;

/**
 * Thrown when the uploaded file is missing, empty, or not supported.
 */
public class InvalidFileException extends RuntimeException {

    public InvalidFileException(String message) {
        super(message);
    }

    public InvalidFileException(String message, Throwable cause) {
        super(message, cause);
    }
}
