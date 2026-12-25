import type { movies } from "@/db/schema";
import type { MovieDTO } from "@/lib/types";

export function toMovieDTO(m: typeof movies.$inferSelect): MovieDTO {
  return {
    id: m.id,
    title: m.title,
    synopsis: m.synopsis,
    durationMin: m.durationMin,
    ageRating: m.ageRating,
    posterPath: m.posterPath,
    releaseStatus: m.releaseStatus,
    releaseDate: m.releaseDate ? m.releaseDate.toISOString() : null,
    genres: m.genres,
    cast: m.cast,
  };
}
