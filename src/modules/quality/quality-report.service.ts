import {inspectBookIntegrity,difficultyConsistency as measureConsistency,difficultyGroup} from "@/lib/v1-integrity";
import {studioMetadata} from "@/lib/project-contract";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export interface QualityReport {
  bookId: string;
  generatedAt: string;
  score: number;
  totalPuzzles: number;
  validPuzzles: number;
  verifiedSolutions: number;
  duplicates: number;
  difficultyConsistency: number;
  warnings: string[];
  recommendations: string[];
  details: {
    puzzleId: string;
    displayNumber: number;
    score: number;
    status: "valid" | "warning" | "error";
    issues: string[];
  }[];
}

export interface QualityReportData {
  score: number;
  totalPuzzles: number;
  validPuzzles: number;
  verifiedSolutions: number;
  duplicates: number;
  difficultyConsistency: number;
  warnings: string[];
  recommendations: string[];
  details: any[];
}

export class QualityReportService {
  /**
   * Generate a quality report for a book
   */
  static async generateReport(bookId: string, persist=true): Promise<QualityReport | null> {
    try {
      // Get the book with all puzzles
      const book = await prisma.book.findUnique({
        where: { id: bookId },
        include: {
          bookPuzzles: {
            include: {
              puzzle: true,
              puzzleVersion: true,
              solution: true,
            },
            orderBy: {
              position: "asc",
            },
          },
        },
      });

      if (!book) {
        throw new Error("Book not found");
      }

      const integrity=inspectBookIntegrity(book),mixed=(studioMetadata(book.generationSettings).engine as {type?:string}|undefined)?.type==="mixed";
      const totalPuzzles = book.bookPuzzles.length;
      if (totalPuzzles === 0) {
        return {
          bookId,
          generatedAt:new Date().toISOString(),
          score: 0,
          totalPuzzles: 0,
          validPuzzles: 0,
          verifiedSolutions: 0,
          duplicates: 0,
          difficultyConsistency: 0,
          warnings: ["No puzzles found in this book"],
          recommendations: ["Generate puzzles for this book"],
          details: [],
        };
      }

      let validPuzzles = 0;
      let verifiedSolutions = 0;
      let duplicateCount = 0;
      const warnings: string[] = [];
      const recommendations: string[] = [];
      const details: any[] = [];
      const scores: number[] = [];
      const groups=new Map<string,number[]>();
      const issueById=new Map(integrity.details.map(d=>[d.id,d.issues]));

      // Validate each puzzle
      for (const bookPuzzle of book.bookPuzzles) {
        const puzzle = bookPuzzle.puzzle;
        const solution = bookPuzzle.solution;
        const issues: string[] = [];
        let status: "valid" | "warning" | "error" = "valid";

        const content=bookPuzzle.puzzleVersion.data;
        const errors=issueById.get(bookPuzzle.id)??["Missing integrity result"];
        if(errors.length){issues.push(...errors);status="error";}else{verifiedSolutions++;}

        // Check puzzle quality score
        const qualityScoreNum = puzzle.qualityScore
          ? Number(puzzle.qualityScore)
          : 0;
        if (qualityScoreNum < 70) {
          issues.push(`Quality score is low (${puzzle.qualityScore}/100)`);
          status = status === "error" ? "error" : "warning";
        }

        // Check difficulty label
        if (!puzzle.difficultyLabel) {
          issues.push("Difficulty label is missing");
          status = status === "error" ? "error" : "warning";
        }

        if(puzzle.difficultyScore!==null&&Number.isFinite(puzzle.difficultyScore)){scores.push(puzzle.difficultyScore);const group=difficultyGroup(content,mixed);const values=groups.get(group)??[];values.push(puzzle.difficultyScore);groups.set(group,values);}
        if (status !== 'error') {
          validPuzzles++;
        }

        details.push({
          puzzleId: puzzle.id,
          displayNumber: bookPuzzle.displayNumber,
          score: puzzle.qualityScore ? Number(puzzle.qualityScore) : 0,
          status,
          issues,
        });
      }

      duplicateCount=integrity.duplicates;
      const difficultyConsistency=measureConsistency(groups);
      if(scores.length>1&&difficultyConsistency<50){warnings.push(mixed?"Difficulty varies within comparable puzzle types":"Difficulty consistency is low across puzzles");recommendations.push("Review puzzle difficulty within the selected presets");}
      if(integrity.recipeInvalid){warnings.push("Mixed book recipe is invalid");recommendations.push("Review frozen recipe; do not export this project");}
      // Add warnings and recommendations
      if (validPuzzles < totalPuzzles) {
        warnings.push(
          `${totalPuzzles - validPuzzles} puzzles failed validation`,
        );
        recommendations.push("Review and regenerate invalid puzzles");
      }

      if (duplicateCount > 0) {
        warnings.push(`${duplicateCount} duplicate puzzles detected`);
        recommendations.push("Regenerate duplicate puzzles");
      }

      if (!mixed && scores.length > 0) {
        const avgScore = scores.reduce((a, b) => a + b, 0) / scores.length;
        if (avgScore < 40) {
          warnings.push(
            `Average difficulty score is low (${Math.round(avgScore)}/100)`,
          );
          recommendations.push("Consider generating more challenging puzzles");
        }
        if (avgScore > 80) {
          warnings.push(
            `Average difficulty score is high (${Math.round(avgScore)}/100)`,
          );
          recommendations.push(
            "Consider generating easier puzzles for accessibility",
          );
        }
      }

      // Calculate overall score
      const expected = Math.max(book.puzzleCount,totalPuzzles,1);
      if(book.puzzleCount!==totalPuzzles){warnings.push('Requested and actual puzzle counts differ');recommendations.push('Review book count before export');}
      const validationRate = validPuzzles / expected;
      const solutionRate =
        verifiedSolutions / expected;
      const duplicatePenalty = Math.min(duplicateCount * 5, 30);
      const consistencyBonus = difficultyConsistency > 80 ? 5 : 0;

      const baseScore =
        validationRate * 50 + solutionRate * 30 + difficultyConsistency * 0.15;
      const finalScore = Math.max(
        0,
        Math.min(integrity.recipeInvalid?49:100, baseScore - duplicatePenalty + consistencyBonus),
      );

      // Save the report to the database
      const reportData = {
        bookId: bookId,
        score: new Prisma.Decimal(finalScore),
        totalPuzzles,
        validPuzzles,
        verifiedSolutions,
        duplicates: duplicateCount,
        difficultyConsistency: new Prisma.Decimal(difficultyConsistency),
        warnings: warnings,
        recommendations: recommendations,
        generatedAt:new Date(),
      };

      if(persist)await prisma.bookQualityReport.upsert({where:{bookId},create:reportData,update:reportData});

      return {
        bookId,
        generatedAt:reportData.generatedAt.toISOString(),
        score: finalScore,
        totalPuzzles,
        validPuzzles,
        verifiedSolutions,
        duplicates: duplicateCount,
        difficultyConsistency,
        warnings,
        recommendations,
        details,
      };
    } catch (error) {
      console.error("[QualityReportService] Error generating report:", error);
      return null;
    }
  }

  /**
   * Get a quality report for a book
   */
  static async getReport(bookId: string): Promise<any | null> {
    try {
      return await this.generateReport(bookId,false);
    } catch (error) {
      console.error("[QualityReportService] Error fetching report:", error);
      return null;
    }
  }

  /**
   * Delete a quality report
   */
  static async deleteReport(bookId: string): Promise<boolean> {
    try {
      await prisma.bookQualityReport.delete({
        where: { bookId },
      });
      return true;
    } catch (error) {
      console.error("[QualityReportService] Error deleting report:", error);
      return false;
    }
  }
}
