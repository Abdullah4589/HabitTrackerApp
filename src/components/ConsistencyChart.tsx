import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, Radii } from '../theme';
import { Habit } from '../types';
import { LogIndex, computeConsistencyFromSet } from '../stats';

const WEEKS = 4;
const TOTAL_DAYS = WEEKS * 7;
const DOT_SIZE = 8;
const DOT_GAP = 3;

interface Props {
  habits: Habit[];
  logIndex: LogIndex;
}

function ConsistencyChart({ habits, logIndex }: Props) {
  if (habits.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No habits yet to chart</Text>
      </View>
    );
  }

  return (
    <View>
      {habits.map(habit => {
        const completedDates = logIndex.completedByHabit.get(habit.id);
        const data = computeConsistencyFromSet(completedDates, WEEKS);
        let doneCount = 0;
        for (let i = 0; i < data.length; i++) {
          if (data[i]) doneCount++;
        }
        const pct = Math.round((doneCount / TOTAL_DAYS) * 100);

        return (
          <View key={habit.id} style={styles.row}>
            <View style={styles.labelCol}>
              <Text style={styles.habitLabel} numberOfLines={1}>
                {habit.icon} {habit.name}
              </Text>
              <Text style={[styles.pctText, { color: pct >= 70 ? habit.color : Colors.textSubtle }]}>
                {pct}%
              </Text>
            </View>
            <View style={styles.circlesRow}>
              {data.map((done, i) => (
                <View
                  key={i}
                  style={[
                    styles.circle,
                    { backgroundColor: done ? habit.color : Colors.surfaceMuted },
                    !done && styles.circleEmpty,
                  ]}
                />
              ))}
            </View>
          </View>
        );
      })}
      <View style={styles.dayLabels}>
        <Text style={styles.dayLabel}>4 weeks ago</Text>
        <Text style={styles.dayLabel}>Today</Text>
      </View>
    </View>
  );
}

export default React.memo(ConsistencyChart);

const styles = StyleSheet.create({
  row: {
    marginBottom: 12,
    gap: 6,
  },
  labelCol: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  habitLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginRight: 8,
  },
  pctText: {
    fontSize: 12,
    fontWeight: '700',
  },
  circlesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: DOT_GAP,
  },
  circle: {
    flex: 1,
    height: DOT_SIZE + 4,
    borderRadius: Radii.xs / 2,
  },
  circleEmpty: {
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dayLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  dayLabel: {
    fontSize: 10,
    color: Colors.textSubtle,
    fontWeight: '600',
  },
  empty: {
    padding: 20,
    alignItems: 'center',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 14,
  },
});
