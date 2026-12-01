import React from "react";
import {Composition} from "remotion";
import sample from "../examples/pandora-jar.json";
import {Episode as EpisodeView, totalFrames} from "./engine/Episode";
import {Episode, type EpisodeSpec} from "./spec/schema";

type Props = {episode: unknown};

const View = ({episode}: Props) => <EpisodeView episode={episode as EpisodeSpec} />;

export const Root = () => (
  <Composition
    id="Episode"
    component={View}
    width={1920}
    height={1080}
    fps={24}
    durationInFrames={1}
    defaultProps={{episode: sample as unknown}}
    calculateMetadata={({props}) => {
      const episode = Episode.parse(props.episode);
      return {durationInFrames: totalFrames(episode), fps: episode.fps, props: {episode}};
    }}
  />
);
