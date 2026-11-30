---
layout: default
title: Research
description: Research highlights and publications on numerical methods, protoplanetary disks, and galaxy evolution.
permalink: /research/
background: dust
---

<h1 class="eyebrow section-title">Research</h1>

Stars, planets, and galaxies are far too large and distant to ever be brought into a laboratory. The closest we can get to running controlled experiments on them is with computer simulations, modeling their evolution from physical first principles. As an undergraduate, I used numerical hydrodynamics methods to study the evolution of protoplanetary disks, in order to understand how gravitational disk-planet interaction and thermodynamics may have shaped the wide cavities and majestic spirals in observed systems.

As the level of detail accessible to observations increases, so too must our computational treatment of the underlying physics. As a PhD student and a postdoc, I have developed extensions to the [PLUTO](https://plutocode.ph.unito.it) hydrodynamics code to stably and accurately capture the dynamical and thermodynamical coupling of gas, dust, and radiation. Post-processing snapshots from these simulations with the Monte Carlo radiative-transfer tool [RADMC3D](https://www.ita.uni-heidelberg.de/~dullemond/software/radmc-3d/) has predicted sometimes striking observational consequences.<!---In the future, I want to incorporate AI/ML somehow.--> The research highlights below describe a selection of my work; a full publication list can be found in [my CV]({{ '/cvs/cv_2026_10.pdf' | relative_url }}).

<div id="disk-viz" class="disk-viz"></div>
<!---<script defer src="{{ '/assets/js/disk-viz.js' | relative_url }}"></script>-->

## Numerical methods

<details markdown="1">
<summary><h3>Radiation hydrodynamics with multiple dust species</h3><span class="paper-summary">Simulating how gas, radiation, and different dust populations exchange energy and dynamically evolve in planet-forming disks. <span class="paper-links"><a href="https://doi.org/10.1051/0004-6361/202661657">Paper</a> · <a href="https://arxiv.org/abs/2609.30252">arXiv: 2609.30252</a></span></span></summary>

**Muley, Dhruv**; Melon Fuksman, Julio David; Sudarshan, Prakruti; Ziampras, Alexandros; Flock, Mario. *Astronomy and Astrophysics*, accepted (2026).
{: .paper-citation }

<figure>
  <img src="{{ '/images/analytical_vs_numerical_temps_0d.png' | relative_url }}" alt="Comparison of analytical and numerical temperatures for gas and multiple dust species over time" loading="lazy">
  <figcaption>Temperature coupling of multiple dust species and gas, including contributions from frictional heating.</figcaption>
</figure>

In this work, we generalize the previous three-temperature method (3T; see below) to include the thermodynamic interaction of gas and radiation with multiple dust fluids, which can be configured to reflect a size or compositional distribution. While smaller dust grains are entrained in the gas, larger dust grains tend to decouple, settling to the midplane or accumulating at pressure maxima, introducing a spatial dependence in the dust distribution—and thus, opacity and collisional-cooling rates. To capture these effects accurately, our method also separately computes dust dynamics, including collisional momentum coupling and turbulent concentration diffusion. With these features, our method can self-consistently compute the densities, velocities, and temperatures of gas and multiple dust species in a single simulation, which can readily be fed to Monte Carlo radiative transfer (MCRT) post-processing tools and instrument-specific reduction pipelines to produce mock images across a wide range of wavelengths.
</details>

<details markdown="1">
<summary><h3>Three-temperature radiation hydrodynamics with PLUTO</h3><span class="paper-summary">A three-temperature method models how gas, dust, and radiation exchange heat in planet-forming disks. <span class="paper-links"><a href="https://www.aanda.org/articles/aa/full_html/2023/10/aa47101-23/aa47101-23.html">Paper</a> · <a href="https://arxiv.org/abs/2308.03504">arXiv: 2308.03504</a></span></span></summary>

**Muley, Dhruv**; Melon Fuksman, Julio David; Klahr, Hubert. *Astronomy and Astrophysics*, 678, A162 (2023).
{: .paper-citation }

<figure>
  <img src="{{ '/images/three_temp_fig.jpeg' | relative_url }}" alt="Evolution of gas, dust, and radiation temperatures toward equilibrium" loading="lazy">
  <figcaption>Exchange of energy between gas, dust, and radiation; after some time, the gas and dust come into equilibrium with one another before relaxing simultaneously to the radiation temperature.</figcaption>
</figure>

In a protoplanetary disk system, stellar irradiation strikes the disk at the τ=1 optical surface, where it is absorbed, thermalized, and propagated throughout the bulk of the disk; the balance between the incident stellar radiation and reprocessed thermal radiation determines its temperature structure. Although most of the disk's mass and heat capacity is contained within the gas component, most of its opacity—and thus, most of the interaction with these radiation fields—is associated with the dust component, typically held to constitute just 1% of the total mass. Thus, heating and cooling of the disk must be mediated by gas-grain collisions, a process not typically included in hydrodynamical situations. To meet this need and better model the thermodynamics of protoplanetary disks, we have developed a "three-temperature scheme" (3T) for the PLUTO hydrodynamics code, incorporating thermal coupling between gas, dust, and radiation. Transport of radiation takes place using the explicit [M1 scheme](https://iopscience.iop.org/article/10.3847/1538-4357/abc879) already present in PLUTO, while the local energy-exchange source terms are treated implicitly using a Newton-Raphson scheme. This project forms the foundation of my doctoral work, and serves as a starting point for future work including the dynamics and thermodynamics of multiple dust species (small micron/sub-micron grains well-coupled to the gas, as well as larger millimeter/submillimeter grains that settle to the midplane).
</details>

## Protoplanetary disks

<details markdown="1">
<summary><h3>Can gap-edge illumination excite spirals in protoplanetary disks?</h3><span class="paper-summary">
Self-consistent radiation hydrodynamics encourages the development of large-scale, shadow-driven spiral structure, which simpler thermodynamic prescriptions lack. <span class="paper-links">Paper <a href="https://www.aanda.org/articles/aa/full_html/2024/10/aa51554-24/aa51554-24.html">1</a>, <a href="https://www.aanda.org/articles/aa/full_html/2026/01/aa57938-25/aa57938-25.html">2</a> · arXiv: <a href="https://arxiv.org/abs/2408.16461">2408.16461</a>, <a href="https://arxiv.org/abs/2511.22527">2511.22527</a></span></span></summary>

**Muley, Dhruv**; Melon Fuksman, Julio David; Klahr, Hubert. *Astronomy and Astrophysics*, 690, A355 (2024).<br />
**Muley, Dhruv**; Hühn, León-Alexander; Jiang, Haochang; Melon Fuksman, Julio David. *Astronomy and Astrophysics*, 705, A239 (2025).
{: .paper-citation }


<!---
<summary><h3>Thermal and kinematic signatures of accreting protoplanets</h3><span class="paper-summary">How do radiation transfer, dust-gas thermal coupling, and planetary accretion luminosity affect the observable signatures of nascent planets? <span class="paper-links"><a href="https://www.aanda.org/articles/aa/full\_html/2024/07/aa49739-24/aa49739-24.html">Paper</a> · <a href="https://arxiv.org/abs/2405.03375">arXiv: 2405.03375</a></span></span></summary>

**Muley, Dhruv**; Melon Fuksman, Julio David; Klahr, Hubert. *Astronomy and Astrophysics*, 687, A213 (2024).
-->
Description coming soon!
</details>

<details markdown="1">
<summary><h3>Observational signatures of planets in protoplanetary disks: Temperature structures in spiral arms</h3><span class="paper-summary">How do planet mass and disk cooling rate influence the strength of planet-driven spiral arms?. <span class="paper-links"><a href="https://doi.org/10.3847/1538-3881/ac141f">Paper</a> · <a href="https://arxiv.org/abs/2107.06323">arXiv: 2107.06323</a></span></span></summary>

**Muley, Dhruv**; Dong, Ruobing; Fung, Jeffrey. *The Astronomical Journal*, 162, 4 (2021).
{: .paper-citation }

As a research assistant with Ruobing Dong at the University of Victoria, I simulated the strength and observability of the spiral temperature perturbations created by planet-driven spirals in protoplanetary disks, for a range of cooling prescriptions (effectively isothermal, intermediate, and effectively adiabatic). We found that the spirals generated by Saturn- and Jupiter-mass planets in adiabatic disks should be clearly detectable in the 12-CO brightness temperature—creating signatures reminiscent of those found in the TW Hya system by [Richard Teague *et al.*](https://iopscience.iop.org/article/10.3847/1538-4357/ac88ca). Buoyancy spirals were found to be thin but prominent close to the planet, while Lindblad spirals extended further away.
</details>

<details markdown="1">
<summary><h3>PDS 70: A transition disk sculpted by a single planet?</h3><span class="paper-summary">A single multi-Jupiter-mass planet on an eccentric orbit is capable of carving a wide, deep cavity, such as that seen in the PDS 70 transition disk. <span class="paper-links"><a href="https://iopscience.iop.org/article/10.3847/2041-8213/ab24d0">Paper</a> · <a href="https://arxiv.org/abs/1902.07191">arXiv: 1902.07191</a></span></span></summary>

**Muley, Dhruv**; Fung, Jeffrey; van der Marel, Nienke. *The Astrophysical Journal Letters*, 879, 1 (2019).
{: .paper-citation }

<figure>
  <img src="{{ '/images/PDS_70_ESO.jpg' | relative_url }}" alt="Scattered-light image of the PDS 70 disk and its planet candidate" loading="lazy">
  <figcaption>The PDS 70 system, imaged in scattered-light by SPHERE. The super-Jupiter planet candidate, PDS 70b, is visible as a bright blob to the right of the coronagraph. <strong>Credit:</strong> ESO/A. Müller et al.</figcaption>
</figure>

Planets have long been believed to have formed in circumstellar disks, but how exactly they influence disk evolution and dispersal has remained a mystery. The PDS 70 system—one of a handful in which a planet candidate has been directly imaged within its natal disk—provides a valuable window onto this process. Traditional theory states that the super-Jupiter companion, located at 22 au, should exchange angular momentum with disk material and carve out a gap of approximately equal width. Indeed, PDS 70 does have a gap—but it extends to ~65 AU, making it twice as wide as the theory predicts! To make matters more puzzling, this wide gap is not an anomaly, but rather represents many late-stage "transition disks" in the process of dispersing to give way to planetary systems.

Using the [PEnGUIn](http://w.astro.berkeley.edu/%7Efung/penguin.html) hydrodynamical code, we simulated the accretion and orbital evolution of the companion, PDS 70b, in its disk over the system's ~5 Myr lifetime. We find that when the planet reaches super-Jupiter mass, it spontaneously becomes eccentric and accretes from a broader region of the disk. This "fiducial" model accurately reproduces the gap profile observed in PDS 70, which our 100+ alternative models (varying disk temperature, density, fixed vs. moving planets, etc.) failed to do. Moreover, the fiducial setup is simple and requires little fine-tuning for its predictive power. Our results show that single, super-Jupiter planets can sculpt the characteristic wide cavities of transition disks, and that the high eccentricities measured for such planets may in part arise from disk-planet interaction.
</details>

## Galaxies and cosmology

<details markdown="1">
<summary><h3>Progenitor-mass-dependent yields amplify intrinsic scatter in dwarf-galaxy elemental abundance ratios</h3><span class="paper-summary">Allowing supernova yields to vary with stellar mass increases the spread of elemental abundances in simulated dwarf galaxies. <span class="paper-links"><a href="https://doi.org/10.1093/mnras/stab2572">Paper</a> · <a href="https://arxiv.org/abs/2008.04901">arXiv: 2008.04901</a></span></span></summary>

**Muley, Dhruv**; Wheeler, Coral R.; Hopkins, Philip F.; Wetzel, Andrew; Emerick, Andrew; Kereš, Dušan. *Monthly Notices of the Royal Astronomical Society*, 508, 1, 508–515 (2021).
{: .paper-citation }

The [FIRE](https://fire.northwestern.edu/about-fire/) project has, over the past decade, produced increasingly accurate simulations of galaxy evolution, addressing problems from missing-satellites to the Kennicutt-Schmidt relation. Among the remaining discrepancies is the fact that in observed stars, the ratio of α-elements (e.g., Mg, Si, Ca, Ti) to iron ([α/Fe]) exhibits a wide intrinsic scatter at any given metallicity [Fe/H]; in simulations, however, stars tend to lie on a tight [α/Fe]-[Fe/H] relation. One potential cause is that in typical simulations, all Type II supernovae (which produce most α-elements, particularly at early times) are identical, with uniform IMF-averaged yields. Thus, when they enrich the surrounding gas (which subsequently forms future generations of stars), they do so with a constant ratio of [α/Fe].

In reality, however, the yields of Type II supernovae, and thus the production of α-elements and Fe, can vary substantially for different progenitor masses. To account for this in the FIRE simulations, I spent my summer 2019 as a SURF fellow at Caltech, implementing time- (and thus progenitor-mass-) dependent yields from the NuGrid stellar evolution suite. Our simulations of dwarf galaxies show a clearly wider scatter in [α/Fe] for each [Fe/H]. In the future, our prescription could be used to perform mock galactic archaeology on individual stellar populations within simulated Milky Way-type galaxies.
</details>
