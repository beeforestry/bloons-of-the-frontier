// t292: the inner loops of the smoke and fire solver (see bake.py). gcc -O3 -march=native -fopenmp -ffast-math -shared -fPIC fluid.c -o fluid.so
#include <math.h>
#include <string.h>
#define ID(x,y,z) (((size_t)(y)*nz+(z))*nx+(x))
static inline float cl(float a,float lo,float hi){return a<lo?lo:a>hi?hi:a;}
static inline float tri(const float*f,int nx,int ny,int nz,float x,float y,float z,float*mn,float*mx){
  x=cl(x,0,nx-1.001f);y=cl(y,0,ny-1.001f);z=cl(z,0,nz-1.001f);int i=x,j=y,k=z;float a=x-i,b=y-j,c=z-k;
  size_t o=ID(i,j,k),sy=(size_t)nz*nx,sz=nx;float q[8]={f[o],f[o+1],f[o+sz],f[o+sz+1],f[o+sy],f[o+sy+1],f[o+sy+sz],f[o+sy+sz+1]};
  if(mn){float lo=q[0],hi=q[0];for(int n=1;n<8;n++){if(q[n]<lo)lo=q[n];if(q[n]>hi)hi=q[n];}*mn=lo;*mx=hi;}
  float e=q[0]+(q[1]-q[0])*a,g=q[2]+(q[3]-q[2])*a,h=q[4]+(q[5]-q[4])*a,l=q[6]+(q[7]-q[6])*a;e+=(g-e)*c;h+=(l-h)*c;return e+(h-e)*b;}
// MacCormack advection, clamped. arrays are [y][z][x]; y is up
void advect(const float*f,float*out,float*tmp,const float*u,const float*v,const float*w,int nx,int ny,int nz,float dt){
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++)for(int z=0;z<nz;z++)for(int x=0;x<nx;x++){size_t o=ID(x,y,z);tmp[o]=tri(f,nx,ny,nz,x-dt*u[o],y-dt*v[o],z-dt*w[o],0,0);}
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++)for(int z=0;z<nz;z++)for(int x=0;x<nx;x++){size_t o=ID(x,y,z);float back=tri(tmp,nx,ny,nz,x+dt*u[o],y+dt*v[o],z+dt*w[o],0,0),lo,hi;
    tri(f,nx,ny,nz,x-dt*u[o],y-dt*v[o],z-dt*w[o],&lo,&hi);out[o]=cl(tmp[o]+0.5f*(f[o]-back),lo,hi);}
}
#define D(f,s,a,n) (0.5f*(((a)<(n)-1?f[o+(s)]:f[o])-((a)>0?f[o-(s)]:f[o])))
void diverge(const float*u,const float*v,const float*w,float*d,int nx,int ny,int nz){size_t sy=(size_t)nz*nx,sz=nx;
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++)for(int z=0;z<nz;z++)for(int x=0;x<nx;x++){size_t o=ID(x,y,z);
    // faces halfway between cells; nothing goes through the box
    float r=x<nx-1?0.5f*(u[o]+u[o+1]):0,l=x>0?0.5f*(u[o]+u[o-1]):0,t=y<ny-1?0.5f*(v[o]+v[o+sy]):0,b=y>0?0.5f*(v[o]+v[o-sy]):0,f=z<nz-1?0.5f*(w[o]+w[o+sz]):0,k=z>0?0.5f*(w[o]+w[o-sz]):0;d[o]=r-l+t-b+f-k;}}
void subgrad(float*u,float*v,float*w,const float*p,int nx,int ny,int nz){size_t sy=(size_t)nz*nx,sz=nx;
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++)for(int z=0;z<nz;z++)for(int x=0;x<nx;x++){size_t o=ID(x,y,z);u[o]-=D(p,1,x,nx);v[o]-=D(p,sy,y,ny);w[o]-=D(p,sz,z,nz);}}
// vorticity confinement: puts back the curls the grid smears out
void confine(float*u,float*v,float*w,float*a,float*b,float*c,float*m,int nx,int ny,int nz,float eps){size_t sy=(size_t)nz*nx,sz=nx;
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++)for(int z=0;z<nz;z++)for(int x=0;x<nx;x++){size_t o=ID(x,y,z);a[o]=D(w,sy,y,ny)-D(v,sz,z,nz);b[o]=D(u,sz,z,nz)-D(w,1,x,nx);c[o]=D(v,1,x,nx)-D(u,sy,y,ny);m[o]=sqrtf(a[o]*a[o]+b[o]*b[o]+c[o]*c[o]);}
  #pragma omp parallel for schedule(static)
  for(int y=0;y<ny;y++)for(int z=0;z<nz;z++)for(int x=0;x<nx;x++){size_t o=ID(x,y,z);float gx=D(m,1,x,nx),gy=D(m,sy,y,ny),gz=D(m,sz,z,nz),l=1.f/(sqrtf(gx*gx+gy*gy+gz*gz)+1e-4f);gx*=l;gy*=l;gz*=l;
    u[o]+=eps*(gy*c[o]-gz*b[o]);v[o]+=eps*(gz*a[o]-gx*c[o]);w[o]+=eps*(gx*b[o]-gy*a[o]);}}
