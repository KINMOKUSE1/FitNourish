package com.fitnourish.onboarding;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "body_measurements")
public class BodyMeasurement {
    @Id
    public String id;
    public String studentId;
    public LocalDate measuredDate;
    public Double weightKg;
    public Double heightCm;
    public Double bodyFatPct;
    public String note;
    public LocalDateTime createdAt = LocalDateTime.now();

    public BodyMeasurement() {}
}
