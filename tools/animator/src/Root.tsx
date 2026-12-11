import React from "react";
import {Composition} from "remotion";
import "./theme/load-fonts";
import sample from "../examples/pandora-jar.json";
import {Episode as EpisodeView, totalFrames} from "./engine/Episode";
import {Thumbnail} from "./engine/Thumbnail";
import {Episode, type EpisodeSpec} from "./spec/schema";

type Props = {episode: unknown};

const View = ({episode}: Props) => <EpisodeView episode={episode as EpisodeSpec} />;

type ThumbnailProps = Props & {words: string; variant: number};
export const ThumbnailView = ({episode, ...props}: ThumbnailProps) => <Thumbnail episode={episode as EpisodeSpec} {...props} />;

export const Root = () => (<>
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
  <Composition id="Thumbnail" component={ThumbnailView} width={1280} height={720} fps={24} durationInFrames={1}
    defaultProps={{episode: sample as unknown, words: "SHE OPENED IT", variant: 1}}
    calculateMetadata={({props}) => ({props: {...props, episode: Episode.parse(props.episode)}})}
  />
</>);
