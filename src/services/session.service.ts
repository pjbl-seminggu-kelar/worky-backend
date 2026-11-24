import { prisma } from '../config/db';
import { AppError } from '../utils/errors';
import { StreakService } from './streak.service';

export class SessionService {
  static async startSession(
    userId: string,
    data: { exerciseId: string; planId?: string; sessionName?: string; modelVersion: string }
  ) {
    const exercise = await prisma.exercise.findUnique({ where: { id: data.exerciseId } });
    if (!exercise) {
      throw new AppError(404, 'Latihan tidak ditemukan');
    }

    // Auto-abandon sesi IN_PROGRESS lama yang menggantung milik user ini
    if ((prisma.workoutSession as any)?.updateMany) {
      await prisma.workoutSession.updateMany({
        where: { userId, status: 'IN_PROGRESS' },
        data: { status: 'ABANDONED' },
      });
    }

    const session = await prisma.workoutSession.create({
      data: {
        userId,
        exerciseId: data.exerciseId,
        planId: data.planId,
        sessionName: data.sessionName || `Sesi ${exercise.name}`,
        modelVersion: data.modelVersion,
        status: 'IN_PROGRESS',
      },
    });

    return session;
  }

  static async logEvents(userId: string, sessionId: string, events: any[]) {
    const session = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppError(404, 'Sesi latihan tidak ditemukan');
    }

    const createdEvents = await prisma.workoutEvent.createMany({
      data: events.map((e) => ({
        sessionId,
        eventType: e.eventType,
        repIndex: e.repIndex,
        errorCode: e.errorCode,
        startMs: BigInt(e.startMs),
        endMs: e.endMs ? BigInt(e.endMs) : null,
        durationMs: e.durationMs,
        confidence: e.confidence,
        details: e.details || {},
      })),
    });

    return createdEvents;
  }

 static async completeSession(userId: string, sessionId: string, summary: any) {
    const session = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppError(404, 'Sesi latihan tidak ditemukan');
    }

    const assessedAttempts = summary.validReps + summary.invalidReps;
    const validRepRate = assessedAttempts > 0 ? (summary.validReps / assessedAttempts) * 100 : 0;

    const updatedSession = await prisma.workoutSession.update({
      where: { id: sessionId },
      data: {
        completedAt: new Date(),
        activeDurationSeconds: summary.activeDurationSeconds,
        totalAttempts: summary.totalAttempts,
        totalReps: summary.totalReps,
        validReps: summary.validReps,
        invalidReps: summary.invalidReps,
        unassessedAttempts: summary.unassessedAttempts,
        validHoldSeconds: summary.validHoldSeconds,
        validRepRate: validRepRate,
        status: 'COMPLETED',
      },
      include: {
        exercise: { select: { name: true, slug: true } },
        workoutEvents: true,
      },
    });

    // 2. TAMBAHKAN DI SINI: Cek apakah seluruh target exercise hari ini sudah selesai
    const streakInfo = await StreakService.checkAndTriggerDailyStreak(userId);

    // 3. Kembalikan data sesi beserta info streak terbaru ke frontend
    return {
      ...updatedSession,
      streakInfo, // berisi: { isCompletedToday: boolean, currentStreakDays: number }
    };
  }

  static async getUserHistory(userId: string) {
    const sessions = await prisma.workoutSession.findMany({
      where: { userId, status: 'COMPLETED' },
      orderBy: { createdAt: 'desc' },
      include: {
        exercise: {
          select: { name: true, slug: true, category: true },
        },
      },
    });

    return sessions;
  }

  static async getSessionById(userId: string, sessionId: string) {
    const session = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
      include: {
        exercise: { select: { name: true, slug: true, category: true } },
        workoutEvents: { orderBy: { startMs: 'asc' } },
      },
    });

    if (!session) {
      throw new AppError(404, 'Sesi latihan tidak ditemukan');
    }

    return session;
  }

  static async abandonSession(userId: string, sessionId: string) {
    const session = await prisma.workoutSession.findFirst({
      where: { id: sessionId, userId },
    });

    if (!session) {
      throw new AppError(404, 'Sesi latihan tidak ditemukan');
    }

    if (session.status === 'COMPLETED') {
      throw new AppError(400, 'Sesi latihan yang sudah selesai tidak dapat dibatalkan');
    }

    const updatedSession = await prisma.workoutSession.update({
      where: { id: sessionId },
      data: {
        status: 'ABANDONED',
      },
    });

    return updatedSession;
  }
}