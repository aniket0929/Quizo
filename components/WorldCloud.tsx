"use client";
import * as d3 from "d3";
import cloud from "d3-cloud";
import React, { useEffect, useRef } from "react";

type Props = {
  formattedTopics: { text: string; value: number }[];
};

const WordCloud = ({ formattedTopics }: Props) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const layout = cloud<{ text: string; value: number }>()
      .size([600, 400])
      .words(formattedTopics.map(d => ({ ...d })))
      .padding(5)
      .rotate(() => 0)
      .font("Times")
      .fontSize(d => Math.log2(d.value) * 5 + 16)
      .on("end", draw);

    layout.start();

    function draw(words: any) {
      const svg = d3.select(svgRef.current);
      svg.selectAll("*").remove(); // clear previous render

      svg
        .attr("viewBox", "0 0 600 400")
        .append("g")
        .attr("transform", "translate(300,200)")
        .selectAll("text")
        .data(words)
        .enter()
        .append("text")
        .style("font-size", (d: any) => `${d.size}px`)
        .style("fill", "black")
        .attr("text-anchor", "middle")
        .attr("transform", (d: any) => `translate(${d.x},${d.y})rotate(${d.rotate})`)
        .text((d: any) => d.text)
        .on("click", (event, d: any) => {
          window.location.href = "/quiz?topic=" + d.text;
        });
    }
  }, [formattedTopics]);

  return <svg ref={svgRef}></svg>;
};

export default WordCloud;
