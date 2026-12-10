package com.fitnourish.demo;

import com.fitnourish.admin.Exercise;
import com.fitnourish.admin.ExerciseRepository;
import com.fitnourish.auth.Account;
import com.fitnourish.auth.AccountRepository;
import com.fitnourish.feedback.Feedback;
import com.fitnourish.feedback.FeedbackRepository;
import com.fitnourish.feedback.Question;
import com.fitnourish.feedback.QuestionRepository;
import com.fitnourish.nutrition.NutritionAdvice;
import com.fitnourish.nutrition.NutritionRepository;
import com.fitnourish.plan.PlanItemRepository;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.plan.TrainingPlanItem;
import com.fitnourish.profile.CoachProfile;
import com.fitnourish.profile.CoachProfileRepository;
import com.fitnourish.profile.StudentProfile;
import com.fitnourish.profile.StudentProfileRepository;
import com.fitnourish.record.ExecutionRecord;
import com.fitnourish.record.RecordRepository;
import com.fitnourish.relationship.CoachingRelationship;
import com.fitnourish.relationship.RelationshipRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 全部为虚构演示数据，不含真实隐私。
 * 库为空时自动播种；管理员 reset 时清空并重播，保证可重复演示。
 */
@Component
public class DemoDataSeeder implements ApplicationRunner {
    private final AccountRepository accounts;
    private final StudentProfileRepository studentProfiles;
    private final CoachProfileRepository coachProfiles;
    private final RelationshipRepository relationships;
    private final ExerciseRepository exercises;
    private final PlanRepository plans;
    private final PlanItemRepository planItems;
    private final NutritionRepository nutrition;
    private final RecordRepository records;
    private final QuestionRepository questions;
    private final FeedbackRepository feedbacks;
    private final PasswordEncoder encoder;

    public DemoDataSeeder(AccountRepository accounts, StudentProfileRepository studentProfiles,
                          CoachProfileRepository coachProfiles, RelationshipRepository relationships,
                          ExerciseRepository exercises, PlanRepository plans, PlanItemRepository planItems,
                          NutritionRepository nutrition, RecordRepository records,
                          QuestionRepository questions, FeedbackRepository feedbacks,
                          PasswordEncoder encoder) {
        this.accounts = accounts;
        this.studentProfiles = studentProfiles;
        this.coachProfiles = coachProfiles;
        this.relationships = relationships;
        this.exercises = exercises;
        this.plans = plans;
        this.planItems = planItems;
        this.nutrition = nutrition;
        this.records = records;
        this.questions = questions;
        this.feedbacks = feedbacks;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        seedIfEmpty();
    }

    @Transactional
    public synchronized void seedIfEmpty() {
        if (accounts.count() > 0) {
            return;
        }
        seed();
    }

    @Transactional
    public synchronized void reset() {
        feedbacks.deleteAll();
        questions.deleteAll();
        records.deleteAll();
        planItems.deleteAll();
        plans.deleteAll();
        nutrition.deleteAll();
        relationships.deleteAll();
        studentProfiles.deleteAll();
        coachProfiles.deleteAll();
        exercises.deleteAll();
        accounts.deleteAll();
        seed();
    }

    private void seed() {
        String password = encoder.encode("demo1234");

        account("T-001", "t001", password, "学员", "林小测");
        account("T-002", "t002", password, "学员", "陈小验");
        account("U-001", "u001", password, "学员", "测试学员");
        account("C-001", "c001", password, "教练", "王教练");
        account("C-002", "c002", password, "教练", "李教练");
        account("A-001", "a001", password, "管理员", "管理员甲");

        studentProfile("SP-001", "T-001", "增肌", "初级", 3, "哑铃");
        studentProfile("SP-002", "T-002", "减脂", "初级", 2, "无器械");
        studentProfile("SP-003", "U-001", "保持健康", "初级", 2, "哑铃");

        coachProfile("CP-001", "C-001", "王教练", "专注力量训练");
        coachProfile("CP-002", "C-002", "李教练", "专注体能训练");

        CoachingRelationship relation = new CoachingRelationship();
        relation.id = "REL-001";
        relation.coachId = "C-001";
        relation.studentId = "T-001";
        relation.status = "ACTIVE";
        relation.createdAt = LocalDateTime.of(2026, 11, 1, 9, 0);
        relationships.save(relation);

        Exercise exercise = new Exercise();
        exercise.id = "ACT-001";
        exercise.name = "哑铃卧推";
        exercise.enabled = true;
        exercise.createdAt = LocalDateTime.of(2026, 11, 1, 8, 0);
        exercises.save(exercise);

        TrainingPlan published = plan("P-001", "T-001", "C-001", "published", "manual",
                LocalDate.of(2026, 11, 9), 1, "C-001", LocalDateTime.of(2026, 11, 8, 20, 0));
        planItem("PI-001", "P-001", "ACT-001", "哑铃卧推", 3, 10, 12, 0);

        TrainingPlan stubDraft = plan("D-001", "T-001", "C-001", "draft", "ai-stub",
                LocalDate.of(2026, 11, 16), 2, null, null);
        planItem("PI-002", "D-001", "ACT-001", "哑铃卧推", 3, 8, 10, 0);

        NutritionAdvice publishedAdvice = nutrition("N-002", "T-001", "C-001", "published", "manual",
                "每日蛋白质摄入充足", "早餐补充蛋白质，训练后及时进食。", "鸡胸肉、米饭、青菜",
                1, "C-001", LocalDateTime.of(2026, 11, 8, 20, 30));
        nutrition("N-001", "T-001", "C-001", "draft", "ai-stub",
                "控制精制碳水", "三餐规律，减少油炸食品。", "鸡蛋、燕麦、青菜",
                2, null, null);

        ExecutionRecord trainingRecord = record("R-001", "T-001", "TRAINING", "P-001", null,
                LocalDate.of(2026, 11, 10), LocalDateTime.of(2026, 11, 10, 10, 0));
        trainingRecord.requiredSets = 3;
        trainingRecord.completedSets = 2;
        trainingRecord.feeling = "偏累";
        trainingRecord.planSnapshot = "哑铃卧推 3组×10次 12kg";
        records.save(trainingRecord);

        ExecutionRecord mealRecord = record("M-001", "T-001", "MEAL", null, "N-002",
                LocalDate.of(2026, 11, 10), LocalDateTime.of(2026, 11, 10, 12, 0));
        mealRecord.mealTime = "午餐";
        mealRecord.mealText = "鸡胸肉、米饭、青菜";
        records.save(mealRecord);

        ExecutionRecord weightOne = record("W-001", "T-001", "WEIGHT", null, null,
                LocalDate.of(2026, 11, 3), LocalDateTime.of(2026, 11, 3, 8, 0));
        weightOne.weightKg = 61.5;
        records.save(weightOne);

        ExecutionRecord weightTwo = record("W-002", "T-001", "WEIGHT", null, null,
                LocalDate.of(2026, 11, 10), LocalDateTime.of(2026, 11, 10, 8, 0));
        weightTwo.weightKg = 62.5;
        records.save(weightTwo);

        Question question = new Question();
        question.id = "Q-001";
        question.recordId = "R-001";
        question.studentId = "T-001";
        question.content = "第三组没完成，需要补练吗？";
        question.createdAt = LocalDateTime.of(2026, 11, 11, 10, 0);
        questions.save(question);

        Feedback feedback = new Feedback();
        feedback.id = "F-001";
        feedback.questionId = "Q-001";
        feedback.coachId = "C-001";
        feedback.content = "本周不补练，下周期降低组数";
        feedback.createdAt = LocalDateTime.of(2026, 11, 11, 11, 0);
        feedbacks.save(feedback);
    }

    private void account(String id, String username, String passwordHash, String role, String displayName) {
        Account account = new Account();
        account.id = id;
        account.username = username;
        account.passwordHash = passwordHash;
        account.role = role;
        account.displayName = displayName;
        account.enabled = true;
        account.createdAt = LocalDateTime.of(2026, 11, 1, 8, 0);
        accounts.save(account);
    }

    private void studentProfile(String id, String studentId, String goal, String experience,
                                int sessions, String equipment) {
        StudentProfile profile = new StudentProfile();
        profile.id = id;
        profile.studentId = studentId;
        profile.goal = goal;
        profile.experience = experience;
        profile.sessionsPerWeek = sessions;
        profile.equipment = equipment;
        profile.updatedAt = LocalDateTime.of(2026, 11, 2, 9, 0);
        studentProfiles.save(profile);
    }

    private void coachProfile(String id, String coachId, String name, String bio) {
        CoachProfile profile = new CoachProfile();
        profile.id = id;
        profile.coachId = coachId;
        profile.displayName = name;
        profile.bio = bio;
        profile.updatedAt = LocalDateTime.of(2026, 11, 2, 9, 0);
        coachProfiles.save(profile);
    }

    private TrainingPlan plan(String id, String studentId, String coachId, String status, String source,
                              LocalDate date, int version, String confirmedBy, LocalDateTime confirmedAt) {
        TrainingPlan plan = new TrainingPlan();
        plan.id = id;
        plan.studentId = studentId;
        plan.coachId = coachId;
        plan.status = status;
        plan.source = source;
        plan.trainingDate = date;
        plan.version = version;
        plan.confirmedBy = confirmedBy;
        plan.confirmedAt = confirmedAt;
        plan.createdAt = confirmedAt == null ? LocalDateTime.of(2026, 11, 8, 19, 0) : confirmedAt.minusHours(1);
        plans.save(plan);
        return plan;
    }

    private void planItem(String id, String planId, String exerciseId, String name,
                          int sets, int reps, double weight, int order) {
        TrainingPlanItem item = new TrainingPlanItem();
        item.id = id;
        item.planId = planId;
        item.exerciseId = exerciseId;
        item.exerciseName = name;
        item.sets = sets;
        item.reps = reps;
        item.weightKg = weight;
        item.sortOrder = order;
        planItems.save(item);
    }

    private NutritionAdvice nutrition(String id, String studentId, String coachId, String status, String source,
                                      String goal, String body, String meal, int version,
                                      String confirmedBy, LocalDateTime confirmedAt) {
        NutritionAdvice advice = new NutritionAdvice();
        advice.id = id;
        advice.studentId = studentId;
        advice.coachId = coachId;
        advice.status = status;
        advice.source = source;
        advice.goal = goal;
        advice.body = body;
        advice.mealExample = meal;
        advice.version = version;
        advice.confirmedBy = confirmedBy;
        advice.confirmedAt = confirmedAt;
        advice.createdAt = confirmedAt == null ? LocalDateTime.of(2026, 11, 8, 19, 30) : confirmedAt.minusHours(1);
        nutrition.save(advice);
        return advice;
    }

    private ExecutionRecord record(String id, String studentId, String type, String planId, String adviceId,
                                   LocalDate date, LocalDateTime createdAt) {
        ExecutionRecord record = new ExecutionRecord();
        record.id = id;
        record.studentId = studentId;
        record.type = type;
        record.planId = planId;
        record.adviceId = adviceId;
        record.recordDate = date;
        record.createdAt = createdAt;
        records.save(record);
        return record;
    }

    public Map<String, Object> counts() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("accounts", accounts.count());
        body.put("relationships", relationships.count());
        body.put("plans", plans.count());
        body.put("nutrition", nutrition.count());
        body.put("records", records.count());
        body.put("questions", questions.count());
        body.put("feedback", feedbacks.count());
        return body;
    }
}
