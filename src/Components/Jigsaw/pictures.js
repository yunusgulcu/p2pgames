import boating from "./assets/boating.jpg";
import snow from "./assets/snow.jpg";
import starry from "./assets/starry.jpg";
import sunrise from "./assets/sunrise.jpg";
import wave from "./assets/wave.jpg";

// Paintings in the public domain, their photographs too, made smaller, from
// Wikimedia Commons (https://commons.wikimedia.org/wiki/File:…)
export const PICTURES = [
  // Tsunami_by_hokusai_19th_century.jpg
  { src: wave, name: "The Great Wave off Kanagawa", by: "Hokusai" },
  // Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg
  { src: starry, name: "The Starry Night", by: "Vincent van Gogh" },
  // Pieter_Bruegel_the_Elder_-_Hunters_in_the_Snow_(Winter)_-_Google_Art_Project.jpg
  { src: snow, name: "The Hunters in the Snow", by: "Pieter Bruegel" },
  // Monet_-_Impression,_Sunrise.jpg
  { src: sunrise, name: "Impression, Sunrise", by: "Claude Monet" },
  // Pierre-Auguste_Renoir_-_Luncheon_of_the_Boating_Party_-_Google_Art_Project.jpg
  {
    src: boating,
    name: "Luncheon of the Boating Party",
    by: "Pierre-Auguste Renoir",
  },
];
