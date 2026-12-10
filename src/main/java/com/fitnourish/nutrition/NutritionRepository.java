package com.fitnourish.nutrition;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface NutritionRepository extends JpaRepository<NutritionAdvice, String> {
    List<NutritionAdvice> findByStudentIdAndStatusOrderByCreatedAtDesc(String studentId, String status);
    List<NutritionAdvice> findByStudentIdOrderByCreatedAtDesc(String studentId);
    Optional<NutritionAdvice> findFirstByStudentIdOrderByVersionDesc(String studentId);
}
