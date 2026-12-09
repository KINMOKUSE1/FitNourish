package com.fitnourish.plan;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "training_plans")
public class TrainingPlan {
    @Id
    public String id;
    public String studentId;
    public String coachId;
    public String status;
    public String source;
    public LocalDate trainingDate;
    public int version;
    public String confirmedBy;
    public LocalDateTime confirmedAt;
    public LocalDateTime createdAt = LocalDateTime.now();

    public TrainingPlan() {}
}
