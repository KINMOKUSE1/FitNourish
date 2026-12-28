package com.fitnourish.onboarding;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface BodyMeasurementRepository extends JpaRepository<BodyMeasurement, String> {
    List<BodyMeasurement> findByStudentIdOrderByMeasuredDateAscCreatedAtAsc(String studentId);
}
