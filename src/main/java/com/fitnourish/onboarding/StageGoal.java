package com.fitnourish.onboarding;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "stage_goals")
public class StageGoal {
    @Id
    public String id;
    public String studentId;
    public String goalText;
    public LocalDate targetDate;
    public String status = "ACTIVE";
    public LocalDateTime createdAt = LocalDateTime.now();

    public StageGoal() {}
}
