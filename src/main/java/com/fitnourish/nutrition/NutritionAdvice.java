package com.fitnourish.nutrition;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "nutrition_advice")
public class NutritionAdvice {
    @Id
    public String id;
    public String studentId;
    public String coachId;
    public String status;
    public String goal;
    public String body;
    public String mealExample;
    public String source;
    public int version;
    public String confirmedBy;
    public LocalDateTime confirmedAt;
    public LocalDateTime createdAt = LocalDateTime.now();

    public NutritionAdvice() {}
}
