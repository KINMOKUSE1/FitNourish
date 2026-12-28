package com.fitnourish.library;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "food_library")
public class FoodLibraryItem {
    @Id
    public String id;
    public String name;
    public String category;
    public Double kcalPer100g;
    public boolean enabled = true;
    public LocalDateTime createdAt = LocalDateTime.now();

    public FoodLibraryItem() {}
}
