package com.fitnourish.common;

import java.util.concurrent.atomic.AtomicLong;

public final class Ids {
    private static final AtomicLong SEQ = new AtomicLong(1000);

    private Ids() {}

    public static String next(String prefix) {
        return prefix + "-" + SEQ.incrementAndGet();
    }
}
