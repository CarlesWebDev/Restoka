// Test data only. The story is the app's own sample data, so every test that uses
// it also checks that data. Import ./test-helpers first in the test file.
import { createTestUser } from "./test-helpers";
import { ensureCafe } from "./cafes";
import { fillSampleData, type SampleData } from "./sample-data";

export type Story = SampleData;

// A date in Indonesia, `daysAgo` days before today. Negative is the future.
export const jakartaDate = (daysAgo: number) =>
  new Date(Date.now() + 7 * 3_600_000 - daysAgo * 86_400_000).toISOString().slice(0, 10);

// A signed-in test user whose cafe holds the story.
export async function createStoryUser() {
  const user = await createTestUser();
  try {
    const cafeId = await ensureCafe({ id: user.userId });
    return { ...user, cafeId, story: await fillSampleData({ userId: user.userId, cafeId }) };
  } catch (error) {
    // The caller registers cleanup only after this returns, so clean up here.
    await user.cleanup();
    throw error;
  }
}
