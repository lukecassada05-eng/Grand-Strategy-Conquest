// Province raster generator.
// Every pixel belongs to a "group" (a merged real-world region, the wasteland, or the sea).
// Each group gets a given number of seeds; seeds grow over pixels of their own group only
// (graph Voronoi with Dijkstra, cost from a noise/river/ridge field), then weighted Lloyd relaxation.
// A group with one seed becomes exactly one province, so real boundaries are kept.
//
// usage: voronoi W H group.bin(int32) weight.bin(float) counts.bin(int32 per group) iters seed out.bin(int32) cost.bin(float)
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>

static int W, H, G;
static int32_t *grp, *lab, *counts;
static float *wt, *cm, *coslat;
static uint32_t *dist;
typedef struct { int x, y, g; } Seed;
static Seed *seeds; static int nSeeds;
static uint64_t rng = 88172645463325252ULL;
static double rnd(void){ rng ^= rng<<13; rng ^= rng>>7; rng ^= rng<<17; return (rng>>11)*(1.0/9007199254740992.0); }
static inline int wrapx(int x){ return x<0? x+W : (x>=W? x-W : x); }

#define NB 2048
typedef struct { int32_t *d; int n, cap; } Bucket;
static Bucket B[NB];
static void bpush(uint32_t b, int32_t v){ Bucket *k=&B[b%NB]; if(k->n==k->cap){k->cap=k->cap?k->cap*2:1024;k->d=realloc(k->d,k->cap*4);} k->d[k->n++]=v; }

static void grow(void){
  long N=(long)W*H;
  for(long i=0;i<N;i++){ lab[i]=-1; dist[i]=0xFFFFFFFF; }
  for(int b=0;b<NB;b++) B[b].n=0;
  for(int s=0;s<nSeeds;s++){ long i=(long)seeds[s].y*W+seeds[s].x; lab[i]=s; dist[i]=0; bpush(0,(int32_t)i); }
  uint32_t cur=0; long pending=nSeeds;
  int dx8[8]={1,-1,0,0,1,1,-1,-1}, dy8[8]={0,0,1,-1,1,-1,1,-1};
  while(pending>0){
    Bucket *k=&B[cur%NB];
    while(k->n>0){
      int32_t i=k->d[--k->n]; pending--;
      if(dist[i]!=cur) continue;
      int x=i%W, y=i/W; int32_t g=grp[i]; float cx=coslat[y];
      for(int d=0;d<8;d++){
        int ny=y+dy8[d]; if(ny<0||ny>=H) continue;
        int nx=wrapx(x+dx8[d]); long j=(long)ny*W+nx;
        if(grp[j]!=g) continue;
        float hx=dx8[d]?cx*10.f:0.f, vy=dy8[d]?10.f:0.f;
        float mult = 0.5f*(cm[i]+cm[j]);
        uint32_t cost=(uint32_t)(sqrtf(hx*hx+vy*vy)*mult+0.5f); if(cost<1) cost=1; if(cost>NB-1) cost=NB-1;
        uint32_t nd=cur+cost;
        if(nd<dist[j]){ dist[j]=nd; lab[j]=lab[i]; bpush(nd,(int32_t)j); pending++; }
      }
    }
    cur++;
  }
}

static void place_seeds(void){
  long N=(long)W*H;
  // pixel lists per group
  int32_t *start=calloc(G+1,4), *pix=malloc(N*4), *pos;
  for(long i=0;i<N;i++) start[grp[i]+1]++;
  for(int g=0;g<G;g++) start[g+1]+=start[g];
  pos=malloc((G+1)*4); memcpy(pos,start,(G+1)*4);
  for(long i=0;i<N;i++) pix[pos[grp[i]]++]=(int32_t)i;
  long total=0; for(int g=0;g<G;g++) total+=counts[g];
  seeds=malloc(sizeof(Seed)*(total+G+16)); nSeeds=0;
  // components inside each group: islands that deserve their own seed get one first
  int32_t *comp=malloc(N*4); for(long i=0;i<N;i++) comp[i]=-1;
  int32_t *stack=malloc(N*4);
  int *placed=calloc(G,sizeof(int));
  double *gw=calloc(G,sizeof(double)); for(long i=0;i<N;i++) gw[grp[i]]+=wt[i];
  int nc=0;
  for(int g=0; g<G; g++){
    for(int k=start[g]; k<start[g+1]; k++){
      int32_t i0=pix[k]; if(comp[i0]>=0) continue;
      int sp=0; stack[sp++]=i0; comp[i0]=nc; double cw=0; long best=i0; double bw=-1;
      while(sp){ int32_t i=stack[--sp]; cw+=wt[i]; double r=wt[i]*(0.5+rnd()); if(r>bw){bw=r;best=i;}
        int x=i%W,y=i/W; int nb[4][2]={{x+1,y},{x-1,y},{x,y+1},{x,y-1}};
        for(int q=0;q<4;q++){ int ny=nb[q][1]; if(ny<0||ny>=H) continue; int nx=wrapx(nb[q][0]); long j=(long)ny*W+nx; if(comp[j]<0&&grp[j]==g){comp[j]=nc;stack[sp++]=(int32_t)j;} } }
      double expected = gw[g]>0 ? cw*counts[g]/gw[g] : 0;
      if((expected>=0.45 || placed[g]==0 && cw>=gw[g]*0.5) && placed[g]<counts[g]){ seeds[nSeeds].x=best%W; seeds[nSeeds].y=best/W; seeds[nSeeds].g=g; nSeeds++; placed[g]++; }
      nc++;
    }
    int need=counts[g]-placed[g]; if(need<=0) continue;
    double step=gw[g]/need, acc=0, next=rnd()*step;
    for(int k=start[g]; k<start[g+1] && need>0; k++){ int32_t i=pix[k]; acc+=wt[i];
      while(acc>=next && need>0){ seeds[nSeeds].x=i%W; seeds[nSeeds].y=i/W; seeds[nSeeds].g=g; nSeeds++; need--; next+=step; } }
  }
  fprintf(stderr,"groups=%d components=%d seeds=%d\n",G,nc,nSeeds);
  free(comp);free(stack);free(start);free(pix);free(pos);
}

static void lloyd(void){
  double *sx=calloc(nSeeds,8),*sy=calloc(nSeeds,8),*sw=calloc(nSeeds,8);
  long N=(long)W*H;
  for(long i=0;i<N;i++){ int l=lab[i]; if(l<0) continue; int x=i%W,y=i/W;
    int dx=x-seeds[l].x; if(dx>W/2) dx-=W; if(dx<-W/2) dx+=W;
    double w=wt[i]+1e-9; sx[l]+=w*dx; sy[l]+=w*(y-seeds[l].y); sw[l]+=w; }
  for(int s=0;s<nSeeds;s++){ if(sw[s]<=0) continue;
    int nx=wrapx(seeds[s].x+(int)lround(sx[s]/sw[s])), ny=seeds[s].y+(int)lround(sy[s]/sw[s]);
    if(ny<0) ny=0; if(ny>=H) ny=H-1;
    if(lab[(long)ny*W+nx]==s){ seeds[s].x=nx; seeds[s].y=ny; } }
  free(sx);free(sy);free(sw);
}

int main(int argc,char**argv){
  if(argc<10){fprintf(stderr,"usage\n");return 1;}
  W=atoi(argv[1]);H=atoi(argv[2]);
  long N=(long)W*H;
  grp=malloc(N*4); wt=malloc(N*4); lab=malloc(N*4); dist=malloc(N*4); coslat=malloc(H*4); cm=malloc(N*4);
  FILE*f=fopen(argv[3],"rb"); if(fread(grp,4,N,f)!=(size_t)N) return 1; fclose(f);
  f=fopen(argv[4],"rb"); if(fread(wt,4,N,f)!=(size_t)N) return 1; fclose(f);
  f=fopen(argv[5],"rb"); fseek(f,0,SEEK_END); G=ftell(f)/4; fseek(f,0,SEEK_SET); counts=malloc(G*4); if(fread(counts,4,G,f)!=(size_t)G) return 1; fclose(f);
  int iters=atoi(argv[6]); rng ^= (uint64_t)atoll(argv[7])*2654435761ULL;
  f=fopen(argv[9],"rb"); if(fread(cm,4,N,f)!=(size_t)N) return 1; fclose(f);
  for(int y=0;y<H;y++){ double lat=78.0-(y+0.5)*134.0/H; coslat[y]=(float)cos(lat*M_PI/180.0); }
  place_seeds();
  for(int it=0;it<iters;it++){ grow(); lloyd(); }
  grow();
  // labels numbered by group order, then seed order: 1..nSeeds (0 = unreached)
  int32_t *remap=malloc(nSeeds*4); int k=1;
  for(int g=0; g<G; g++) for(int s=0;s<nSeeds;s++) if(seeds[s].g==g) remap[s]=k++;
  int32_t *out=malloc(N*4);
  for(long i=0;i<N;i++) out[i]= lab[i]<0?0:remap[lab[i]];
  f=fopen(argv[8],"wb"); fwrite(out,4,N,f); fclose(f);
  printf("%d\n",k-1);
  return 0;
}
