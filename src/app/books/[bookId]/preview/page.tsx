"use client";
import {workspaceFetch} from "@/lib/studio-query-policy";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import {projectLayout,type ProjectLayout} from "@/lib/project-contract";
import {loadPreferences} from "@/lib/studio-preferences";
import {useSession} from "next-auth/react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { BookPreview } from "@/components/book";
import { Loader2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";

interface PuzzlePreviewData {
  id: string;
  displayNumber: number;
  grid: string[][];
  words: string[];
  placedWords: any[];
  solution: any;
  difficultyScore?: number;
  difficultyLabel?: string;
}

interface BookPreviewData {
  bookId: string;
  title: string;
  theme: string;
  puzzleCount: number;
  puzzles: PuzzlePreviewData[];
  targetAudience?: string;
  difficultyLevel?: string;
}

export default function BookPreviewPage() {
  const {data:studioSession}=useSession();
  const params = useParams();
  const router = useRouter();
  const bookId = params.bookId as string;

  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [savedLayout,setSavedLayout]=useState<ProjectLayout|null>(null);
  const [book, setBook] = useState<BookPreviewData | null>(null);

  useEffect(() => {
    const fetchPreview = async () => {
      try {
        setLoading(true);
        const response = await workspaceFetch(`/api/books/${bookId}/preview`);
        const project=await workspaceFetch("/api/projects/"+encodeURIComponent(bookId)).then(r=>r.ok?r.json():null).catch(()=>null);setSavedLayout(projectLayout(project?.generationSettings));
        const data = await response.json();

        if (data.success) {
          setBook(data.data);
        } else {
          toast.error(data.error || "Failed to load preview");
        }
      } catch (error) {
        console.error("Error fetching preview:", error);
        toast.error("Failed to load preview");
      } finally {
        setLoading(false);
      }
    };

    if (bookId) {
      fetchPreview();
    }
  }, [bookId]);

  const handleExport = async () => {
    if (!book || exporting) return;
    setExporting(true);
    const notice = toast.loading("Generating PDF…");
    try {
      const response = await workspaceFetch("/api/books/" + encodeURIComponent(bookId) + "/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pageSize: (savedLayout||loadPreferences(studioSession?.user?.id||"")).pageSize, includeSolutions: true, solutionPlacement: (savedLayout||loadPreferences(studioSession?.user?.id||"")).solutionPlacement }),
      });
      if (!response.ok) {
        const problem = await response.json().catch(() => null);
        throw new Error(problem?.error || "Failed to export PDF");
      }
      if (!response.headers.get("content-type")?.includes("application/pdf")) throw new Error("Server did not return a PDF");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = (book.title.trim() || "puzzle_book") + ".pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      toast.success("PDF downloaded", { id: notice });
      if(response.headers.get("X-Export-History")!=="saved")toast.warning("PDF downloaded, but local export history could not be saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to export PDF", { id: notice });
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  if (loading) {
    return (
      <DashboardLayout>
        <div className="flex items-center justify-center h-96">
          <div className="flex flex-col items-center gap-3">
            <Loader2 size={36} className="animate-spin text-blue-500" />
            <p className="text-gray-500">Loading preview...</p>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  if (!book) {
    return (
      <DashboardLayout>
        <div className="max-w-4xl mx-auto text-center py-12">
          <h2 className="text-2xl font-semibold text-gray-700">Preview Not Available</h2>
          <p className="text-gray-500 mt-2">Could not load book preview.</p>
          <button
            className="mt-4 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            onClick={() => router.push(`/books/${bookId}`)}
          >
            Back to Book
          </button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Header */}
        <div className="flex items-center gap-3">
          <button
            className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors flex items-center gap-1"
            onClick={() => router.push(`/books/${bookId}`)}
          >
            <ArrowLeft size={16} />
            Back
          </button>
          <h1 className="text-2xl font-bold text-gray-800">Book Preview</h1>
        </div>

        {/* Preview */}
        <div className="bg-gray-50 rounded-xl p-2 sm:p-4 min-w-0">
          <BookPreview
            book={book}
            onExport={handleExport}
            exporting={exporting}
            onPrint={handlePrint}
          />
        </div>

        {/* Footer */}
        <div className="text-xs text-gray-400 text-right">
          Preview mode · {book.puzzleCount} puzzles
        </div>
      </div>
    </DashboardLayout>
  );
}
