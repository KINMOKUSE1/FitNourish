package com.fitnourish;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration;

/**
 * FitNourish 应用入口。
 * 本轮为 T01 演示级最小实现，会话数据存于内存，重启后丢失；
 * 尚未接入数据库，故排除 DataSource 自动配置（T01 的 AC 不涉及持久化）。
 */
@SpringBootApplication(exclude = DataSourceAutoConfiguration.class)
public class FitNourishApplication {
    public static void main(String[] args) {
        SpringApplication.run(FitNourishApplication.class, args);
    }
}
