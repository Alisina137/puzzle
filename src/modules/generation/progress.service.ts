import { prisma } from '@/lib/prisma';


export interface ProgressStatus {
  bookId: string;
  status: 'pending' | 'generating' | 'ready' | 'failed' | 'canceled' | 'draft';
  progress: number;
  generated: number;
  total: number;
  failedPuzzles: number;
  jobId?: string;
  error?: string;
  qualityScore?: number;
}

export class ProgressService {
  /**
   * Get the current generation progress for a book.
   */
  static async getProgress(bookId: string): Promise<ProgressStatus> {
    const book = await prisma.book.findUnique({
      where: {
        id: bookId,
      },
      include: { _count: { select: { bookPuzzles: true } } },
    });

    if (!book) {
      throw new Error('Book not found');
    }

    const generated = book._count.bookPuzzles;
    const total = book.puzzleCount;

    const calculatedProgress =
      total > 0
        ? Math.min(100, Math.round((generated / total) * 100))
        : 0;

    const job=await prisma.generationJob.findFirst({where:{bookId},orderBy:{createdAt:'desc'},select:{id:true,error:true}});
    const progress: ProgressStatus = {
      jobId:job?.id,error:job?.error||undefined,
      bookId: book.id,
      status: book.status as ProgressStatus['status'],
      progress: calculatedProgress,
      generated,
      total,
      failedPuzzles: book.status === 'failed' ? Math.max(0,total-generated) : 0,
      qualityScore: book.qualityScore
        ? Number(book.qualityScore)
        : undefined,
    };

    // Database progress remains available during Redis outages.
    return progress;
  }

  /**
   * Cancel the active generation job for a book.
   */
  static async cancelGeneration(
    bookId: string,
  ): Promise<boolean> {
    try {
      const { generationQueue } = await import('@/lib/queue');
      const job = await generationQueue.getJob('generate-' + bookId);
      if (job && !['waiting','delayed'].includes(await job.getState())) return false;

      if (!job) {
        return false;
      }

      await job.remove();

      return true;
    } catch (error) {
      console.error(
        'Failed to cancel generation:',
        error,
      );

      throw error;
    }
  }
}