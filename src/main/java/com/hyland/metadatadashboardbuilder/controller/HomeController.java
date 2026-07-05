package com.hyland.metadatadashboardbuilder.controller;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HomeController {

    @GetMapping("/")
    public String home() {
        return "Metadata Dashboard Builder Backend is running!";
    }
}
