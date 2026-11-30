package com.youtube.automation.config;

import org.hibernate.community.dialect.SQLiteDialect;

import java.sql.Types;

public class SqliteDialect extends SQLiteDialect {

    @Override
    public boolean equivalentTypes(int expected, int actual) {
        // SQLite's INTEGER PRIMARY KEY aliases its signed 64-bit row ID.
        return (expected == Types.BIGINT && actual == Types.INTEGER) || super.equivalentTypes(expected, actual);
    }
}
