import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Valid activity fields are required'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || !Number.isInteger(minutes)
    || minutes < 1
  ) {
    throw Object.assign(new Error('Valid activity fields are required'), { status: 400 });
  }

  if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(teamId)) {
    throw Object.assign(new Error('Valid user and team IDs are required'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id').lean(),
    Team.findById(teamId).select('_id').lean(),
  ]);

  if (!user || !team) {
    throw Object.assign(new Error('User or team not found'), { status: 404 });
  }

  return Activity.create({
    user: userId,
    team: teamId,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(_input: unknown) {
  if (!_input || typeof _input !== 'object') {
    throw Object.assign(new Error('Team name and mascot are required'), { status: 400 });
  }

  const { name, mascot, members } = _input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };

  if (
    typeof name !== 'string'
    || name.trim().length === 0
    || typeof mascot !== 'string'
    || mascot.trim().length === 0
  ) {
    throw Object.assign(new Error('Team name and mascot are required'), { status: 400 });
  }

  const memberIds = members === undefined
    ? []
    : members;

  if (!Array.isArray(memberIds) || memberIds.some((memberId) => typeof memberId !== 'string' || !mongoose.isValidObjectId(memberId))) {
    throw Object.assign(new Error('Team members must be valid user IDs'), { status: 400 });
  }

  if (memberIds.length > 0) {
    const foundMembers = await User.find({
      _id: { $in: memberIds },
    }).select('_id').lean();

    if (foundMembers.length !== new Set(memberIds).size) {
      throw Object.assign(new Error('One or more team members were not found'), { status: 404 });
    }
  }

  return Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: memberIds,
  });
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate<{ _id: mongoose.Types.ObjectId; totalPoints: number }>([
    {
      $group: {
        _id: '$team',
        totalPoints: { $sum: '$points' },
      },
    },
  ]);

  const teamIds = totals.map(({ _id }) => _id);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamNames = new Map(
    teams.map((team) => [team._id.toString(), team.name]),
  );

  return totals
    .map(({ _id, totalPoints }) => ({
      teamName: teamNames.get(_id.toString()) ?? 'Unknown team',
      totalPoints,
    }))
    .sort((left, right) => {
      if (right.totalPoints !== left.totalPoints) {
        return right.totalPoints - left.totalPoints;
      }
      return left.teamName.localeCompare(right.teamName);
    })
    .map((entry, index) => ({
      ...entry,
      rank: index + 1,
    }));
}

export async function suggestWorkouts(userEmail: string) {
  let email: string;
  try {
    email = decodeURIComponent(userEmail);
  } catch {
    throw Object.assign(new Error('Invalid user email'), { status: 400 });
  }

  const user = await User.findOne({ email }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const recentActivity = await Activity.findOne({ user: user._id })
    .sort({ occurredAt: -1 })
    .lean();

  const focus = user.fitnessGoal || recentActivity?.type;
  let workout = focus
    ? await Workout.findOne({ focus }).lean()
    : null;

  if (!workout && recentActivity?.type) {
    workout = await Workout.findOne({ focus: recentActivity.type }).lean();
  }

  if (!workout) {
    return [];
  }

  const reason = recentActivity?.type
    ? `Matches ${recentActivity.type} activity and ${workout.focus} goal`
    : `Matches ${workout.focus} fitness goal`;

  return [{ ...workout, reason }];
}

export { User };
