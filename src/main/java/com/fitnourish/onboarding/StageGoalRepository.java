package com.fitnourish.onboarding;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StageGoalRepository extends JpaRepository<StageGoal, String> {
    List<StageGoal> findByStudentIdOrderByCreatedAtAsc(String studentId);
}
