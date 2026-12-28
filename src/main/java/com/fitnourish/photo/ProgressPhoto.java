package com.fitnourish.photo;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "progress_photos")
public class ProgressPhoto {
    @Id
    public String id;
    public String studentId;
    public LocalDate recordDate;
    public String storageKey;
    public LocalDateTime createdAt = LocalDateTime.now();

    public ProgressPhoto() {}
}
