package com.fitnourish.record;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "execution_records")
public class ExecutionRecord {
    @Id
    public String id;
    public String studentId;
    public String type;
    public String planId;
    public String adviceId;
    public Integer requiredSets;
    public Integer completedSets;
    public String feeling;
    public String mealTime;
    public String mealText;
    public Double weightKg;
    public LocalDate recordDate;
    public String planSnapshot;
    public LocalDateTime createdAt = LocalDateTime.now();

    public ExecutionRecord() {}
}
