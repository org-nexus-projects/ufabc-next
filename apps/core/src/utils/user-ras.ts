import { UserRaHistoryModel } from '@/models/User.js';

export async function getUserRas(userId: string, currentRa?: number | null) {
  const history = await UserRaHistoryModel.find({ user_id: userId })
    .distinct('ra')
    .exec();

  return [...new Set([...history, ...(currentRa ? [currentRa] : [])])];
}
