import {inspectBookIntegrity} from "@/lib/v1-integrity";
import {studioMetadata} from "@/lib/project-contract";
import { validatePuzzleContent ,puzzleContentIdentity} from "@/lib/book-integrity";
import { prisma } from '@/lib/prisma';
import { PreflightResult, PreflightCheck, KDPRequirements } from './preflight.types.js';
import PDFDocument from 'pdfkit';

export class KDPPreflight {
  private static readonly KDP_REQUIREMENTS: KDPRequirements = {
    pageSize: {
      width: 612, // 8.5 inches in points
      height: 792, // 11 inches in points
      allowed: [
        { width: 612, height: 792, name: 'Letter (8.5 x 11)' },
        { width: 595.28, height: 841.89, name: 'A4 (210 x 297 mm)' },
      ],
    },
    margins: {
      minTop: 36, // 0.5 inch
      minBottom: 36,
      minLeft: 36,
      minRight: 36,
    },
    bleed: {
      required: false,
      minBleed: 18, // 0.125 inch
    },
    fonts: {
      embedded: true,
      allowed: ['Helvetica', 'Times-Roman', 'Courier', 'Arial', 'Times New Roman'],
    },
    images: {
      minDpi: 300,
      maxDpi: 600,
    },
    pages: {
      minPages: 24,
      maxPages: 800,
    },
  };

  /**
   * Run preflight checks on a book
   */
  static async runPreflight(bookId: string): Promise<PreflightResult> {
    const checks: PreflightCheck[] = [];
    
    // Fetch book data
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
            position: 'asc',
          },
        },
      },
    });

    if (!book) {
      return this.createFailedResult('Book not found');
    }

    if(studioMetadata(book.generationSettings).rightsApproved===false)checks.push({name:"Resource rights",passed:false,message:"Review and attest rights for frozen resources before export",severity:"error"});
    const integrity=inspectBookIntegrity(book);
    checks.push({name:"Puzzle integrity",passed:integrity.valid,message:integrity.valid?"Verified saved puzzle content, numbering and recipe":"Review invalid content, numbering or mixed recipe before export",severity:integrity.valid?"info":"error"});
    const engine=studioMetadata(book.generationSettings).engine as {type?:string}|undefined;
    if(engine?.type&&engine.type!=="word-search")checks.push({name:"Measured composer",passed:false,message:"Use the measured page composer for final layout and export checks",severity:"warning"});
    // Run all checks
    checks.push(this.checkPageSize());
    checks.push(this.checkMargins());
    checks.push(this.checkPageCount(book.bookPuzzles.length));
    checks.push(this.checkPuzzleCount(book));
    checks.push(this.checkSolutions(book.bookPuzzles));
    const keys=book.bookPuzzles.map(link=>puzzleContentIdentity(link.puzzleVersion.data));
    const duplicates=keys.length-new Set(keys).size;
    checks.push({name:'Duplicate grids',passed:duplicates===0,message:duplicates?duplicates+' duplicate grids need regeneration':'No exact duplicate grids',severity:duplicates?'error':'info'});
    checks.push(this.checkPuzzleQuality(book.bookPuzzles));
    checks.push(this.checkBookStatus(book.status));
    checks.push(this.checkFonts());

    return this.buildResult(checks);
  }

  /**
   * Check page size
   */
  private static checkPageSize(): PreflightCheck {
    const size = this.KDP_REQUIREMENTS.pageSize;
    const allowed = size.allowed.map((s) => s.name).join(', ');

    // In a real implementation, we would check the actual PDF
    // For now, we'll assume the default is being used
    return {
      name: 'Page Size',
      passed: false,
      message: 'Actual PDF page size not inspected; selected preset checked at export',
      details: 'Allowed: ' + allowed,
      severity: 'warning',
    };
  }

  /**
   * Check margins
   */
  private static checkMargins(): PreflightCheck {
    const margins = this.KDP_REQUIREMENTS.margins;
    
    return {
      name: 'Margins',
      passed: false,
      message: 'Actual PDF margins not inspected',
      details: 'Min: ' + margins.minTop + 'pt top, ' + margins.minBottom + 'pt bottom, ' + margins.minLeft + 'pt left, ' + margins.minRight + 'pt right',
      severity: 'warning',
    };
  }

  /**
   * Check page count
   */
  private static checkPageCount(puzzleCount: number): PreflightCheck {
    const minPages = this.KDP_REQUIREMENTS.pages.minPages;
    const maxPages = this.KDP_REQUIREMENTS.pages.maxPages;
    
    // Estimate pages: title page + puzzles + solutions
    const estimatedPages = 1 + puzzleCount + (puzzleCount > 0 ? Math.ceil(puzzleCount / 2) : 0);
    
    if (estimatedPages < minPages) {
      return {
        name: 'Page Count',
        passed: false,
        message: 'Book may be too short (' + estimatedPages + ' pages estimated)',
        details: 'Minimum recommended: ' + minPages + ' pages (for KDP print)',
        severity: 'warning',
      };
    }
    
    if (estimatedPages > maxPages) {
      return {
        name: 'Page Count',
        passed: false,
        message: 'Book may be too long (' + estimatedPages + ' pages estimated)',
        details: 'Maximum allowed: ' + maxPages + ' pages (for KDP print)',
        severity: 'error',
      };
    }

    return {
      name: 'Page Count',
      passed: true,
      message: estimatedPages + ' pages estimated',
      details: 'Within KDP limits: ' + minPages + ' - ' + maxPages + ' pages',
      severity: 'info',
    };
  }

  /**
   * Check puzzle count
   */
  private static checkPuzzleCount(book: any): PreflightCheck {
    const totalPuzzles = book.puzzleCount;
    const generatedPuzzles = book.bookPuzzles?.length || 0;

    if (generatedPuzzles !== totalPuzzles) {
      return {
        name: 'Puzzle Count',
        passed: false,
        message: 'Requested and actual puzzle counts differ (' + generatedPuzzles + '/' + totalPuzzles + ')',
        details: 'Book status: ' + book.status,
        severity: 'error',
      };
    }

    if (generatedPuzzles === 0) {
      return {
        name: 'Puzzle Count',
        passed: false,
        message: 'No puzzles generated',
        severity: 'error',
      };
    }

    return {
      name: 'Puzzle Count',
      passed: true,
      message: 'All ' + generatedPuzzles + ' puzzles generated',
      severity: 'info',
    };
  }

  /**
   * Check solutions
   */
  private static checkSolutions(bookPuzzles: any[]): PreflightCheck {
    const missingSolutions = bookPuzzles.filter((bp) => bp.puzzleVersion.puzzleId!==bp.puzzleId || bp.solution?.isValid===false || validatePuzzleContent(bp.puzzleVersion.data,bp.solution?.data).length>0);

    if (missingSolutions.length > 0) {
      return {
        name: 'Solutions',
        passed: false,
        message: missingSolutions.length + ' puzzles with missing or invalid solutions',
        details: 'Puzzle numbers: ' + missingSolutions.map(bp => bp.displayNumber).join(', '),
        severity: 'error',
      };
    }

    return {
      name: 'Solutions',
      passed: true,
      message: 'All puzzles have solutions',
      severity: 'info',
    };
  }

  /**
   * Check puzzle quality
   */
  private static checkPuzzleQuality(bookPuzzles: any[]): PreflightCheck {
    const lowQuality = bookPuzzles.filter((bp) => (bp.puzzle.qualityScore || 0) < 50);

    if (lowQuality.length > 0) {
      return {
        name: 'Puzzle Quality',
        passed: false,
        message: lowQuality.length + ' puzzles have low quality scores',
        details: 'Quality score below 50/100 may indicate issues',
        severity: 'warning',
      };
    }

    return {
      name: 'Puzzle Quality',
      passed: true,
      message: 'All puzzles have acceptable quality scores',
      severity: 'info',
    };
  }

  /**
   * Check book status
   */
  private static checkBookStatus(status: string): PreflightCheck {
    if (status !== 'ready' && status !== 'exported') {
      return {
        name: 'Book Status',
        passed: false,
        message: 'Book is not ready for export (status: ' + status + ')',
        details: 'Status must be "ready" to export',
        severity: 'error',
      };
    }

    return {
      name: 'Book Status',
      passed: true,
      message: 'Book is ready for export',
      severity: 'info',
    };
  }

  /**
   * Check fonts
   */
  private static checkFonts(): PreflightCheck {
    return {
      name: 'Fonts',
      passed: false,
      message: 'Font embedding not verified',
      details: 'A separate exported-artifact check is required before commercial print submission',
      severity: 'warning',
    };
  }

  /**
   * Build the result object
   */
  private static buildResult(checks: PreflightCheck[]): PreflightResult {
    const errors = checks.filter((c) => c.severity === 'error' && !c.passed);
    const warnings = checks.filter((c) => c.severity === 'warning' && !c.passed);
    const infos = checks.filter((c) => c.severity === 'info' || c.passed);
    const passedChecks = checks.filter((c) => c.passed);

    return {
      passed: errors.length === 0,
      checks,
      errors,
      warnings,
      infos,
      summary: {
        totalChecks: checks.length,
        passedChecks: passedChecks.length,
        failedChecks: errors.length,
        warningsCount: warnings.length,
      },
    };
  }

  /**
   * Create a failed result
   */
  private static createFailedResult(message: string): PreflightResult {
    const errorCheck: PreflightCheck = {
      name: 'Preflight',
      passed: false,
      message: message,
      severity: 'error',
    };

    return {
      passed: false,
      checks: [errorCheck],
      errors: [errorCheck],
      warnings: [],
      infos: [],
      summary: {
        totalChecks: 1,
        passedChecks: 0,
        failedChecks: 1,
        warningsCount: 0,
      },
    };
  }

  /**
   * Get a readable summary of the preflight result
   */
  static getSummary(result: PreflightResult): string {
    const lines: string[] = [];
    lines.push('========================================');
    lines.push('  KDP PREFLIGHT REPORT');
    lines.push('========================================');
    lines.push('');
    lines.push('Summary:');
    lines.push('  Status: ' + (result.passed ? '? PASSED' : '? FAILED'));
    lines.push('  Checks: ' + result.summary.passedChecks + '/' + result.summary.totalChecks + ' passed');
    lines.push('  Errors: ' + result.summary.failedChecks);
    lines.push('  Warnings: ' + result.summary.warningsCount);
    lines.push('');

    if (result.errors.length > 0) {
      lines.push('Errors:');
      result.errors.forEach((e) => {
        lines.push('  ? ' + e.name + ': ' + e.message);
        if (e.details) lines.push('     ' + e.details);
      });
      lines.push('');
    }

    if (result.warnings.length > 0) {
      lines.push('Warnings:');
      result.warnings.forEach((w) => {
        lines.push('  ?? ' + w.name + ': ' + w.message);
        if (w.details) lines.push('     ' + w.details);
      });
      lines.push('');
    }

    lines.push('========================================');
    return lines.join('\n');
  }
}