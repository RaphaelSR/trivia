export type StreamingPlatform =
  | "netflix"
  | "prime-video"
  | "disney-plus"
  | "max-hbo"
  | "youtube"
  | "outros";

export type FilmGenre =
  | "ação"
  | "aventura"
  | "comédia"
  | "drama"
  | "terror"
  | "ficção-científica"
  | "romance"
  | "thriller"
  | "documentário"
  | "animação"
  | "fantasia"
  | "suspense"
  | "crime"
  | "guerra"
  | "biografia"
  | "história"
  | "música"
  | "família"
  | "western"
  | "outros";

export type CustomFilm = {
  id: string;
  name: string;
  year?: number;
  genre?: FilmGenre;
  streaming?: StreamingPlatform;
  link?: string;
  notes?: string;
  addedBy?: string;
  addedAt: string;
};
