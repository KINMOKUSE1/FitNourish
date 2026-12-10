package com.fitnourish.plan;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "training_plan_items")
public class TrainingPlanItem {
    @Id
    public String id;
    public String planId;
    public String exerciseId;
    public String exerciseName;
    public int sets;
    public int reps;
    public double weightKg;
    public int sortOrder;

    public TrainingPlanItem() {}
}
