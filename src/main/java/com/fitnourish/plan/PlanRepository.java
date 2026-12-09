package com.fitnourish.plan;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PlanRepository extends JpaRepository<TrainingPlan, String> {
    List<TrainingPlan> findByStudentIdAndStatusOrderByTrainingDateDescCreatedAtDesc(String studentId, String status);
    List<TrainingPlan> findByStudentIdOrderByCreatedAtDesc(String studentId);
    Optional<TrainingPlan> findFirstByStudentIdOrderByVersionDesc(String studentId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from TrainingPlan p where p.id = :id")
    Optional<TrainingPlan> findForUpdate(@Param("id") String id);
}
