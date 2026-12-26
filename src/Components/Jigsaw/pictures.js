// each at 1920 px wide, and small, to pick it by
const files = import.meta.glob("./assets/*.webp", {
  eager: true,
  import: "default",
});
const painting = (file, name, by) => ({
  src: files[`./assets/${file}.webp`],
  small: files[`./assets/${file}-small.webp`],
  name,
  by,
});

// Paintings in the public domain, their photographs too, made smaller, from
// Wikimedia Commons (https://commons.wikimedia.org/wiki/File:…)
export const PICTURES = [
  // Tsunami_by_hokusai_19th_century.jpg
  painting("wave", "The Great Wave off Kanagawa", "Hokusai"),
  // Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg
  painting("starry", "The Starry Night", "Vincent van Gogh"),
  // Pieter_Bruegel_the_Elder_-_Hunters_in_the_Snow_(Winter)_-_Google_Art_Project.jpg
  painting("snow", "The Hunters in the Snow", "Pieter Bruegel"),
  // Monet_-_Impression,_Sunrise.jpg
  painting("sunrise", "Impression, Sunrise", "Claude Monet"),
  // Pierre-Auguste_Renoir_-_Luncheon_of_the_Boating_Party_-_Google_Art_Project.jpg
  painting("boating", "Luncheon of the Boating Party", "Pierre-Auguste Renoir"),
  // Pieter_Bruegel_the_Elder_-_The_Tower_of_Babel_(Vienna)_-_Google_Art_Project_-_edited.jpg
  painting("babel", "The Tower of Babel", "Pieter Bruegel"),
  // Pieter_Brueghel_the_Elder_-_The_Dutch_Proverbs_-_Google_Art_Project.jpg
  painting("proverbs", "Netherlandish Proverbs", "Pieter Bruegel"),
  // Pieter_Bruegel_the_Elder_-_Children’s_Games_-_Google_Art_Project.jpg
  painting("children", "Children's Games", "Pieter Bruegel"),
  // A_Sunday_on_La_Grande_Jatte,_Georges_Seurat,_1884.jpg
  painting("jatte", "A Sunday on La Grande Jatte", "Georges Seurat"),
  // Hovhannes_Aivazovsky_-_The_Ninth_Wave_-_Google_Art_Project.jpg
  painting("ninth", "The Ninth Wave", "Ivan Aivazovsky"),
  // The_Fighting_Temeraire,_JMW_Turner,_National_Gallery.jpg
  painting("temeraire", "The Fighting Temeraire", "J. M. W. Turner"),
  // Henri_Rousseau_-_Surprise!.jpg
  painting("tiger", "Tiger in a Tropical Storm", "Henri Rousseau"),
  // Auguste_Renoir_-_Dance_at_Le_Moulin_de_la_Galette_-_Google_Art_Project.jpg
  painting(
    "galette",
    "Dance at Le Moulin de la Galette",
    "Pierre-Auguste Renoir",
  ),
  // "The_School_of_Athens"_by_Raffaello_Sanzio_da_Urbino.jpg
  painting("athens", "The School of Athens", "Raphael"),
  // John_Constable_-_The_Hay_Wain_(1821).jpg
  painting("haywain", "The Hay Wain", "John Constable"),
  // View_of_Delft,_by_Johannes_Vermeer.jpg
  painting("delft", "View of Delft", "Johannes Vermeer"),
  // Vincent_van_Gogh_-_Almond_blossom_-_Google_Art_Project.jpg
  painting("almond", "Almond Blossom", "Vincent van Gogh"),
  // Vincent_van_Gogh_-_De_slaapkamer_-_Google_Art_Project.jpg
  painting("bedroom", "The Bedroom", "Vincent van Gogh"),
  // Canaletto_-_The_Entrance_to_the_Grand_Canal,_Venice_-_Google_Art_Project.jpg
  painting("venice", "The Entrance to the Grand Canal, Venice", "Canaletto"),
  // Red_Fuji_southern_wind_clear_morning.jpg
  painting("fuji", "Fine Wind, Clear Morning", "Hokusai"),
];
